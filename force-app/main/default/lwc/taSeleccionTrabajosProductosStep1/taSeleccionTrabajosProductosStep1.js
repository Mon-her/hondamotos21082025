import { LightningElement, api, track, wire } from 'lwc';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';

// UI API (picklist Categoría de Servicio)
import { getObjectInfo, getPicklistValues } from 'lightning/uiObjectInfoApi';
import WORK_ORDER_OBJECT from '@salesforce/schema/WorkOrder';
import CATEGORIA_SERVICIO_FIELD from '@salesforce/schema/WorkOrder.categoriaServicio__c';

// Apex
import getInitialData from '@salesforce/apex/TA_SeleccionTrabajosProductos.getInitialData';
import getWorkTypes from '@salesforce/apex/TA_SeleccionTrabajosProductos.getWorkTypes';
import sendMainWorkType from '@salesforce/apex/TA_SeleccionTrabajosProductos.sendMainWorkType';
import getWorkTypesRepair from '@salesforce/apex/TA_SeleccionTrabajosReparacion.getWorkTypes';

export default class TaSeleccionTrabajosProductosStep1 extends LightningElement {
    // ===== API (contexto mínimo) =====
    @api headerData;                 // opcional; el Step puede construirlo si no llega
    @api isLyPModeActive; // opcional; para modo L&P
    @api isRepuestosMode; // opcional; para modo Repuestos

    @api
    get workOrderId() { return this._workOrderId; }
    set workOrderId(v) { this._workOrderId = v; this.tryInitialize(); }

    @api
    get recordId() { return this._recordId; }
    set recordId(v) { this._recordId = v; this.tryInitialize(); }

    // ===== Estado =====
    @track isLoading = false;
    @track workTypes = [];
    @track selectedRows = [];
    selectedWorkTypeId = null;

    // Categoría de Servicio (UI API)
    @track selectedCategoriaServicio = null;
    @track categoriaOptions = [];

    // Contexto derivado del initialData
    @track asset = null;       // guardamos el asset real
    assetModel = null;         // asset.Modelo__c
    _initialized = false;
    _workOrderId;
    _recordId;

    // Columnas
    workTypeColumns = [
        { label: 'Nombre', fieldName: 'Name', type: 'text', sortable: true, wrapText: true, initialWidth: 240 },
        { label: 'Duración estimada (mins)', fieldName: 'EstimatedDuration', type: 'number', sortable: true, initialWidth: 180,
          typeAttributes: { minimumFractionDigits: 0, maximumFractionDigits: 0 } },
        { label: 'No. Operación', fieldName: 'OperationNumber', type: 'text', sortable: true, initialWidth: 160 },
        { label: 'Descripción', fieldName: 'Description', type: 'text', sortable: true, wrapText: true, initialWidth: 320 }
    ];

    // ===== Lifecycle =====
    connectedCallback() { this.tryInitialize(); }

    tryInitialize() {
        if (this._initialized) return;
        const woId = this._workOrderId || this._recordId;
        if (!woId) return;          // esperamos a que el Id esté disponible
        this._initialized = true;
        this.initialize(woId);
    }

    async initialize(woId) {
        await this.loadHeaderAndContext(woId);
    }

    // ===== UI API: picklist de Categoría de Servicio =====
    @wire(getObjectInfo, { objectApiName: WORK_ORDER_OBJECT }) objectInfo;
    get recordTypeId() { return this.objectInfo?.data?.defaultRecordTypeId; }

    @wire(getPicklistValues, { recordTypeId: '$recordTypeId', fieldApiName: CATEGORIA_SERVICIO_FIELD })
    wiredCategoriaServicio({ data, error }) {
        if (data) {
            const values = data.values || [];
            this.categoriaOptions = values
                .filter(v => !((v.label||'').toLowerCase().includes('campaña') || (v.value||'').toLowerCase().includes('campaña')))
                .map(v => ({ label: v.label, value: v.value }));
        } else if (error) {
            this.toast('Error', 'No fue posible cargar Categoría de Servicio', 'error');
        }
    }

    // ===== Encabezado + contexto (idéntico al contenedor que funcionaba) =====
    async loadHeaderAndContext(woId) {
        try {
            const init = await getInitialData({ workOrderId: woId });
            const wo = init?.workOrder || {};
            const asset = init?.asset || {};

            // Guardamos asset real y modelo
            this.asset = asset;
            this.assetModel = asset?.Modelo__c || null;

            // Header (opcional, por si deseas mostrarlo en el Step)
            if (!this.headerData) {
                this.headerData = {
                    preOtNumber: wo.WorkOrderNumber,
                    preOtStatus: wo.Status,
                    workOrderClass: wo.claseOT__c || wo.WorkType?.Name,
                    serviceCategory: wo.categoriaServicio__c,
                    vehicleName: asset?.Name,
                    modelLine: asset?.Modelo__c || asset?.ProductCode,
                    tallerName: init?.taller?.Name || ''
                };
            }
        } catch (e) {
            this.toast('Aviso', 'No se pudo obtener el modelo del activo (Modelo__c).', 'warning');
        }
    }

    // ===== Carga de tipos de trabajo (Apex) =====
    async loadWorkTypes() {
        if (!this.selectedCategoriaServicio) return;

        // Validar que el asset tenga Modelo__c
        const model = this.asset?.Modelo__c || null;
        if (!model) {
            this.workTypes = [];
            this.toast('Aviso', 'El activo no tiene Modelo__c; no es posible listar trabajos.', 'warning');
            return;
        }

        this.isLoading = true;
        try {
            // Determinar LyP: prop directa tiene prioridad; si no, fallback a headerData
            const isLyP = (this.isLyPModeActive !== undefined && this.isLyPModeActive !== null)
                ? !!this.isLyPModeActive
                : !!this.headerData?.isLyPModeActive;

            const fn = isLyP ? getWorkTypesRepair : getWorkTypes;

            const resp = await fn({
                categoriaServicio: this.selectedCategoriaServicio,
                assetModel: model
            });

            const list = Array.isArray(resp) ? resp : (resp?.items || resp?.records || resp?.data || []);
            this.workTypes = (list || []).map((r, i) => ({
                Id: r?.Id || r?.id || `rk-${i}`,
                Name: r?.Name || r?.nombre || '',
                EstimatedDuration: Number(r?.EstimatedDuration || r?.duracion || 0),
                OperationNumber: r?.OperationNumber || r?.NoOperacion__c || '',
                Description: r?.Description || r?.descripcion || ''
            }));
        } catch (e) {
            this.toast('Error', this.errorMessage ? this.errorMessage(e) : (e?.body?.message || e?.message || 'Error'), 'error');
        } finally {
            this.isLoading = false;
            }
        }


    // ===== Botonera =====
    get disableNext() {
        return !(this.selectedCategoriaServicio && this.selectedWorkTypeId);
    }

    handlePrevious() {
        this.dispatchEvent(new CustomEvent('previous'));
    }

    async handleNext() {
        if (this.disableNext) {
            this.toast('Error', 'Seleccione una categoría y un tipo de trabajo', 'error');
            return;
        }
        this.isLoading = true;
        try {
            const result = await sendMainWorkType({
                workOrderId: this._workOrderId || this._recordId,
                categoriaServicio: this.selectedCategoriaServicio,
                workTypeId: this.selectedWorkTypeId
            });

            if (result?.isSuccess) {
                this.toast('Éxito', 'Trabajo principal guardado', 'success');
                this.dispatchEvent(new CustomEvent('next', { detail: { saved: true, workTypeId: this.selectedWorkTypeId } }));
            } else if (result?.status === 'INSUFFICIENT_INVENTORY') {
                this.dispatchEvent(new CustomEvent('showinventory', {
                    detail: {
                        insufficient: result.insufficientInventory || [],
                        otherWarehouses: result.inventoryOtherWarehouses || []
                    }
                }));
            } else {
                this.toast('Aviso', result?.status || 'Operación completada con observaciones', 'warning');
            }
        } catch (e) {
            this.toast('Error', this.errorMessage(e), 'error');
        } finally {
            this.isLoading = false;
        }
    }

    // ===== Handlers UI =====
    onCategoriaChange(event) {
        this.selectedCategoriaServicio = event?.detail?.value || null;
        this.selectedRows = [];
        this.selectedWorkTypeId = null;

        // Carga interna de Work Types
        this.loadWorkTypes();

        // Aviso opcional al contenedor
        this.dispatchEvent(new CustomEvent('categchange', { detail: { value: this.selectedCategoriaServicio } }));
    }

    onRowSelection(event) {
        const rows = Array.isArray(event?.detail?.selectedRows) ? event.detail.selectedRows : [];
        const ids = rows.map(r => r.Id).filter(Boolean);
        this.selectedRows = ids;
        this.selectedWorkTypeId = ids.length ? ids[0] : null;

        // Aviso opcional al contenedor
        this.dispatchEvent(new CustomEvent('worktypeselect', {
            detail: { selectedRows: ids, selectedWorkTypeId: this.selectedWorkTypeId }
        }));
    }

    // ===== Derivados / utilidades =====
    get hasHeader() { return !!this.headerData; }
    get isEmpty() { return !this.isLoading && (!this.workTypes || this.workTypes.length === 0); }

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