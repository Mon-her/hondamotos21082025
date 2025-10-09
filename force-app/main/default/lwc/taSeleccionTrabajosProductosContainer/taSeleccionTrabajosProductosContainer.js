import { LightningElement, api, track, wire } from 'lwc';
import { NavigationMixin } from 'lightning/navigation';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';
import { CloseActionScreenEvent } from 'lightning/actions';

// Apex
import getInitialData from '@salesforce/apex/TA_SeleccionTrabajosProductos.getInitialData';
import getWorkTypes from '@salesforce/apex/TA_SeleccionTrabajosProductos.getWorkTypes';
import sendMainWorkType from '@salesforce/apex/TA_SeleccionTrabajosProductos.sendMainWorkType';
import getWorkOrderByNumber from '@salesforce/apex/TA_SeleccionTrabajosProductos.getWorkOrderByNumber';
import getWorkTypesRepair from '@salesforce/apex/TA_SeleccionTrabajosReparacion.getWorkTypes';


// UI API
import { getRecord, getFieldValue } from 'lightning/uiRecordApi';
import WORK_ORDER_OBJECT from '@salesforce/schema/WorkOrder';
import WORKTYPE_FIELD from '@salesforce/schema/WorkOrder.WorkTypeId';
import CATEGORIA_SERVICIO_FIELD from '@salesforce/schema/WorkOrder.categoriaServicio__c';
import { getObjectInfo, getPicklistValues } from 'lightning/uiObjectInfoApi';

export default class TaSeleccionTrabajosProductosContainer extends NavigationMixin(LightningElement) {
    // ===== Entrada =====
    _recordId;
    @api
    get recordId() { return this._recordId; }
    set recordId(v) {
        this._recordId = v;
        // Si el recordId llega después del connectedCallback (Quick Action),
        // resolvemos inmediatamente el contexto y saltamos Step 0.
        if (v) {
            this.resolveFromRecordId(v);
        }
    }

    @api isRepuestosMode = false;
    @api workOrderNumber;           // usado sólo en Global Action (móvil)
    @api calledFromFlujoPrioritario;
    @api finishedFlujoPrioritario;

    // ===== Estado general =====
    @track isBooting = true;
    @track currentStep = 0;         // 0..5 (0 = Step 0 buscar por Pre OT)
    @track headerData;
    @track hasWorkType = false;
    @track hasCampaign = false;

    // Inventario (modal)
    @track showInventoryModal = false;
    @track insufficientInventory = [];
    @track otherWarehouseInventory = [];

    // ===== Step 1 (presentacional) =====
    @track step1CategoriaOptions = [];
    @track step1CategoriaCampanaOptions = [];
    @track step1SelectedCategoria = null;
    @track step1WorkTypes = [];
    @track step1SelectedRows = [];
    step1SelectedWorkTypeId = null;
    isLyPModeActive = false; // Modo LyP Inactivo por defecto

    // ===== Init =====
    connectedCallback() {
        // Si ya viene recordId (muchos Quick Actions lo inyectan antes del hook), arrancamos por ahí.
        if (this._recordId) {
            this.resolveFromRecordId(this._recordId);
        } else {
            // Global Action (sin recordId): mostrar Step 0.
            this.currentStep = 0;
            this.isBooting = false;
            // Si recibimos un número por @api, intentamos resolver en caliente.
            if (this.workOrderNumber) {
                this.autofindByNumber(this.workOrderNumber);
            }
        }
    }

    async autofindByNumber(numberLike) {
        try {
            const wo = await getWorkOrderByNumber({ workOrderNumber: String(numberLike) });
            if (wo?.Id) {
                await this.resolveFromRecordId(wo.Id);
            }
        } catch (e) {
            // no bloquea el flujo; se queda en Step 0
        }
    }

        // CHG-017R.A — Paso inicial: LyP > Repuestos > Normal (solo cuando ya hay WorkType)
        async resolveFromRecordId(woId) {
          if (!woId) return;
          this._recordId = woId;
          this.isBooting = true;
          try {
            await this.loadContext(woId);
        
            // Si hay WorkType (segunda corrida):
            //   - LyP activo  => Step 1 (sobrescribir)
            //   - Repuestos   => Step 2 (ruta 2→5)
            //   - Normal      => Step 5
            // Si NO hay WorkType => Step 1 (único obligatorio)
            this.currentStep = this.hasWorkType
              ? (this.isLyPModeActive ? 1 : (this.isRepuestosMode ? 1 : 5))
              : 1;
        
          } catch (e) {
            this.toast('Error', this.errorMessage(e), 'error');
            this.currentStep = 1;
          } finally {
            this.isBooting = false;
          }
        }


    async loadContext(woId) {
      const init  = await getInitialData({ workOrderId: woId });
      const wo    = init?.workOrder || {};
      const asset = init?.asset || {};

      // Estado base
      this.hasWorkType = Boolean(wo?.WorkTypeId || wo?.WorkType?.Id);
      this.hasCampaign = Boolean((init?.campaignVehicles || []).length > 0);

      // LyP (segunda corrida con RT de LyP)
      this.isLyPModeActive = !!(this.hasWorkType && (wo?.RecordType?.DeveloperName === 'TallerAutoLyPValoracion'));

      // Repuestos desde picklist (PRIORIDAD MÁS BAJA)
      this.isRepuestosMode = (wo?.requiereCotizacionRepuestos__c === 'Si');

      // Header: puedes exponer flags si los consumen los steps
      this.headerData = {
        preOtNumber: wo.WorkOrderNumber,
        preOtStatus: wo.Status,
        isPriority: (wo.attentionPriority__c ? 'Sí' : 'No'),
        workOrderClass: wo.claseOT__c || wo.WorkType?.Name,
        serviceCategory: wo.categoriaServicio__c,
        vehicleName: asset?.Name,
        modelLine: asset?.Modelo__c || asset?.ProductCode,
        tallerName: init?.taller?.Name || '',
        // flags de modo (opcionales para hijos)
        isLyPModeActive: this.isLyPModeActive,
        isRepuestosMode: this.isRepuestosMode
      };
    }

    // ===== Step 0 -> Container =====
    async handleStep0Found(evt) {
         if (this.isBooting) return;
        const { recordId } = evt.detail || {};
        if (!recordId) return;
        await this.resolveFromRecordId(recordId);
    }

    // ===== Wire: confirmar WorkTypeId (salto fiable del Step 1) =====
    // CHG-017R.B — Auto-skip desde Step 1 cuando aparece WorkTypeId
    @wire(getRecord, { recordId: '$_recordId', fields: [WORKTYPE_FIELD] })
    wiredWorkOrder({ data }) {
      if (data) {
        const has = !!getFieldValue(data, WORKTYPE_FIELD);
        this.hasWorkType = has;
    
        if (has && this.currentStep === 1) {
          // Prioridad: LyP > Repuestos > Normal
          this.currentStep = this.isLyPModeActive
            ? 2
            : (this.isRepuestosMode ? 2 : 5);
        }
      }
    }
    

    // ===== UI API picklist para Categoría de Servicio (Step 1) =====
    @wire(getObjectInfo, { objectApiName: WORK_ORDER_OBJECT }) objectInfo;
    get recordTypeId() { return this.objectInfo?.data?.defaultRecordTypeId; }

    @wire(getPicklistValues, { recordTypeId: '$recordTypeId', fieldApiName: CATEGORIA_SERVICIO_FIELD })
    wiredCategoriaServicio({ data, error }) {
        if (data) {
            const values = data.values || [];
            this.step1CategoriaOptions = values
                .filter(v => !((v.label||'').toLowerCase().includes('campaña') || (v.value||'').toLowerCase().includes('campaña')))
                .map(v => ({ label: v.label, value: v.value }));
            this.step1CategoriaCampanaOptions = values
                .filter(v =>  ((v.label||'').toLowerCase().includes('campaña') || (v.value||'').toLowerCase().includes('campaña')))
                .map(v => ({ label: v.label, value: v.value }));

            if (!this.step1SelectedCategoria && this.headerData?.serviceCategory) {
                this.step1SelectedCategoria = this.headerData.serviceCategory;
                this.loadStep1WorkTypes();
            }
        } else if (error) {
            this.toast('Error', 'No fue posible cargar Categoría de Servicio', 'error');
        }
    }

    async loadStep1WorkTypes() {
        if (!this.step1SelectedCategoria || !this.headerData?.modelLine) return;
        try {
            const fn = this.headerData?.isLyPModeActive ? getWorkTypesRepair : getWorkTypes;
            const list = await fn({
            categoriaServicio: this.step1SelectedCategoria,
            assetModel: this.headerData.modelLine
            });
            this.step1WorkTypes = Array.isArray(list) ? list : [];
        } catch (e) {
            this.toast('Error', this.errorMessage(e), 'error');
        }
    }

    handleStep1CategoriaChange(e) {
        this.step1SelectedCategoria = e?.detail?.value || null;
        this.step1SelectedRows = [];
        this.step1SelectedWorkTypeId = null;
        this.loadStep1WorkTypes();
    }

    handleStep1WorkTypeSelect(e) {
        this.step1SelectedRows = e?.detail?.selectedRows || [];
        this.step1SelectedWorkTypeId = e?.detail?.selectedWorkTypeId || null;
    }

    get disableNextFromStep1() {
        return !(this.step1SelectedCategoria && this.step1SelectedWorkTypeId);
    }

    async handleNextFromStep1() {
        if (this.disableNextFromStep1) {
            this.toast('Error', 'Seleccione una categoría y un tipo de trabajo', 'error');
            return;
        }
        try {
            const result = await sendMainWorkType({
                workOrderId: this._recordId,
                categoriaServicio: this.step1SelectedCategoria,
                workTypeId: this.step1SelectedWorkTypeId
            });
            if (result?.isSuccess) {
                this.currentStep = 2;
            } else if (result?.status === 'INSUFFICIENT_INVENTORY') {
                console.log('result',result);
                this.handleShowInventory({
                    detail: {
                        insufficient: result.insufficientInventory || [],
                        otherWarehouses: result.inventoryOtherWarehouses || []
                    }
                });
            } else {
                this.toast('Aviso', result?.status || 'No fue posible guardar el trabajo principal', 'warning');
            }
        } catch (e) {
            this.toast('Error', this.errorMessage(e), 'error');
        }
    }
    clickPrevFromStep2() {
        const child = this.template.querySelector('c-ta-seleccion-trabajos-productos-step2');
            if (child && typeof child.attemptPrevious === 'function') {
                    child.attemptPrevious();
                } else {
                    // Fallback: usar flujo estándar
                    this.handlePrevious();
            }
        }

    clickNextFromStep2() {
        const child = this.template.querySelector('c-ta-seleccion-trabajos-productos-step2');
        if (child && typeof child.attemptNext === 'function') {
            child.attemptNext(); // el child emitirá 'next' SOLO si guardó OK
        } else {
            // Fallback: si no existe método, avanzar como antes (no recomendado)
            this.handleNext();
        }
    }

    clickPrevFromStep3() {
        const child = this.template.querySelector('c-ta-seleccion-trabajos-productos-step3');
            if (child && typeof child.attemptPrevious === 'function') {
                child.attemptPrevious();   // el hijo emitirá 'previous'
            } else {
                this.handlePrevious();     // fallback
            }
        }

    clickNextFromStep3() {
        const child = this.template.querySelector('c-ta-seleccion-trabajos-productos-step3');
            if (child && typeof child.attemptNext === 'function') {
                child.attemptNext();       // el hijo emitirá 'next' (tras autosave si aplica)
            } else {
                this.handleNext();         // fallback
            }
        }
    
    // ===== Derivados =====
    get isStep0() { return !this._recordId && this.currentStep === 0; }
    get isStep1() { return !!this._recordId && this.currentStep === 1; }
    get isStep2() { return !!this._recordId && this.currentStep === 2; }
    get isStep3() { return !!this._recordId && !this.isRepuestosMode && this.currentStep === 3; }
    get isStep4() { return !!this._recordId && !this.isRepuestosMode && this.currentStep === 4; }
    get isStep5() { return !!this._recordId && this.currentStep === 5; }
    get progressStep() { return String(Math.max(1, this.currentStep)); }

    // ===== Handlers comunes (2,3,4) =====
    handleNext() {
        if (this.currentStep === 2) { this.currentStep = (this.isRepuestosMode || this.isLyPModeActive) ? 5 : 3; return; }
        if (this.currentStep === 3) { this.currentStep = (this.hasCampaign && !this.isRepuestosMode) ? 4 : 5; return; }
        if (this.currentStep === 4) { this.currentStep = 5; return; }
        if (this.currentStep === 1) { this.handleNextFromStep1(); }
    }

    handlePrevious() {
        if (this.currentStep === 5) { this.currentStep = (this.isRepuestosMode || this.isLyPModeActive) ? 2 : (this.hasCampaign ? 4 : 3); return; }
        if (this.currentStep === 4) { this.currentStep = 3; return; }
        if (this.currentStep === 3) { this.currentStep = 2; return; }
        if (this.currentStep === 2) {
            if (!this.hasWorkType && !this.isRepuestosMode) { this.currentStep = 1; }
            else { this.closeAction(); }
            return;
        }
        if (this.currentStep === 1) { this.closeAction(); }
        if (this.currentStep === 0) { this.closeAction(); }
    }

    handleRejectCampaigns() { this.hasCampaign = false; this.currentStep = 5; }

    get insufficientInventoryColumns() {
        return [
            { label: 'Referencia', fieldName: 'referencia', type: 'text' },
            { label: 'Producto', fieldName: 'productName', type: 'text' },
            { label: 'Qx requerida', fieldName: 'cantidadRequerida', type: 'number' },
            { label: 'Qx disponible', fieldName: 'cantidadDisponible', type: 'number' }
        ];
    }

    get otherWarehouseColumns() {
        return [
            { label: 'Referencia', fieldName: 'referencia', type: 'text' },
            { label: 'Producto', fieldName: 'productName', type: 'text' },
            { label: 'Qx requerida', fieldName: 'cantidadRequerida', type: 'number' },
            { label: 'Qx disponible', fieldName: 'cantidadDisponible', type: 'number' },
            { label: 'Cód. Bodega', fieldName: 'codigoBodega', type: 'text' }
        ];
    }
    
    handleShowInventory(event) {
        const d = event?.detail || {};
        console.log('d',d);
        this.insufficientInventory   = Array.isArray(d.insufficient)     ? d.insufficient     : [];
        this.otherWarehouseInventory = Array.isArray(d.otherWarehouses)  ? d.otherWarehouses  : [];
        this.showInventoryModal = true;
    }
    closeInventoryModal() { this.showInventoryModal = false; }

    handleDone() { this.closeAction(); }
    closeAction() { this.dispatchEvent(new CloseActionScreenEvent()); }

    handleGotoWorkOrder() {
        this[NavigationMixin.Navigate]({
            type: 'standard__recordPage',
            attributes: { recordId: this._recordId, objectApiName: 'WorkOrder', actionName: 'view' }
        });
    }
    handleGotoEvidencias() {
        this[NavigationMixin.Navigate]({
            type: 'standard__recordRelationshipPage',
            attributes: {
                recordId: this._recordId,
                objectApiName: 'WorkOrder',
                relationshipApiName: 'AttachedContentDocuments',
                actionName: 'view'
            }
        });
    }

    // ===== Utils =====
    toast(title, message, variant) { this.dispatchEvent(new ShowToastEvent({ title, message, variant })); }
    errorMessage(error) {
        try {
            if (error?.body?.message) return error.body.message;
            if (error?.body?.exceptionType) return `${error.body.exceptionType}: ${error.body.message}`;
            if (typeof error === 'string') return error;
            return JSON.stringify(error, Object.getOwnPropertyNames(error));
        } catch (e) { return 'Unknown error occurred'; }
    }
}