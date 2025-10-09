import { LightningElement, api, track, wire } from 'lwc';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';

// Apex
import getInitialData from '@salesforce/apex/TA_SeleccionTrabajosProductos.getInitialData';
import getSecondaryWorkTypes from '@salesforce/apex/TA_SeleccionTrabajosProductos.getSecondaryWorkTypes';
import sendTrabajosSecundarios from '@salesforce/apex/TA_SeleccionTrabajosProductos.sendTrabajosSecundarios';
import getSecondaryWorkTypesRepair from '@salesforce/apex/TA_SeleccionTrabajosReparacion.getSecondaryWorkTypes';

// UI API para picklist de Categoría de Servicio
import WORK_ORDER_OBJECT from '@salesforce/schema/WorkOrder';
import CATEGORIA_SERVICIO_FIELD from '@salesforce/schema/WorkOrder.categoriaServicio__c';
import { getObjectInfo, getPicklistValues } from 'lightning/uiObjectInfoApi';

export default class TaSeleccionTrabajosProductosStep2 extends LightningElement {
  // ===== API =====
  @api workOrderId;   // requerido
  @api headerData;    // opcional (para cabecera)
  @api isLyPModeActive; // opcional (para modo LyP)

  // ===== Estado =====
  @track isLoading = false;
  @track isSaving = false;

  // Datos
  @track allRows = [];
  @track displayRows = [];

  // Selección / filtros
  @track selectedRowKeys = [];
  @track searchTerm = '';
  @track showOnlySelected = false;

  // Categorías secundarias
  @track categoriaOptions = [];
  @track selectedSecondaryCategories = [];

  // Contexto adicional para Apex
  assetModel = null;
  _lypBoot = false;
  // Columnas
  columns = [
    { label: 'Nombre', fieldName: 'Name', type: 'text', wrapText: true, initialWidth: 260 },
    { label: 'Duración (mins)', fieldName: 'EstimatedDuration', type: 'number', initialWidth: 160,
      typeAttributes: { minimumFractionDigits: 0, maximumFractionDigits: 0 } },
    { label: 'No. Operación', fieldName: 'OperationNumber', type: 'text', initialWidth: 160 },
    { label: 'Descripción', fieldName: 'Description', type: 'text', wrapText: true, initialWidth: 320 }
  ];

  // ===== Lifecycle =====
  connectedCallback() { this.initialize(); }

  async initialize() {
    if (!this.workOrderId) return;
    await this.loadHeaderIfNeeded();
    // No se carga la tabla hasta que el usuario elija categorías
  }
  // CHG-010 (D) — boot LyP para disparar limpieza al entrar
  renderedCallback() {
    const isLyP = (this.isLyPModeActive !== undefined && this.isLyPModeActive !== null)
      ? !!this.isLyPModeActive
      : !!this.headerData?.isLyPModeActive;

    if (!this._lypBoot && isLyP) {
      this._lypBoot = true;
      // Llama una sola vez al montar en LyP (dispara limpieza server-side)
      this.loadSecondaryWorkTypes();
    }
  }
  // Header + contexto (modelo de activo)
  async loadHeaderIfNeeded() {
    if (this.headerData && (this.headerData.modelLine || this.headerData.vehicleName)) {
      this.assetModel = this.headerData.modelLine || null;
      return;
    }
    try {
      const init = await getInitialData({ workOrderId: this.workOrderId });
      const wo = init?.workOrder || {};
      const asset = init?.asset || {};
      this.headerData = this.headerData || {
        preOtNumber: wo.WorkOrderNumber,
        preOtStatus: wo.Status,
        workOrderClass: wo.claseOT__c || wo.WorkType?.Name,
        serviceCategory: wo.categoriaServicio__c,
        vehicleName: asset?.Name,
        modelLine: asset?.Modelo__c || asset?.ProductCode,
        tallerName: init?.taller?.Name || ''
      };
      this.assetModel = this.headerData.modelLine || null;
    } catch (e) {
      // header opcional
    }
  }

  // ===== Picklist Categoría de Servicio (para armar la duel-list) =====
  @wire(getObjectInfo, { objectApiName: WORK_ORDER_OBJECT }) objectInfo;
  get recordTypeId() { return this.objectInfo?.data?.defaultRecordTypeId; }

  @wire(getPicklistValues, { recordTypeId: '$recordTypeId', fieldApiName: CATEGORIA_SERVICIO_FIELD })
  wiredCategorias({ data, error }) {
    if (data) {
      const mainCat = (this.headerData?.serviceCategory || '').toLowerCase();
      // Disponibles = todas menos “campaña” y (opcional) la categoría principal de la OT
      this.categoriaOptions = (data.values || [])
        .filter(v => !((v.label||'').toLowerCase().includes('campaña') || (v.value||'').toLowerCase().includes('campaña')))
        .filter(v => (v.value||'').toLowerCase() !== mainCat)
        .map(v => ({ label: v.label, value: v.value }));
    } else if (error) {
      this.toast('Error', 'No fue posible cargar Categorías de Servicio', 'error');
    }
  }

  // ===== Carga y normalización =====
// CHG-010 (C) — conmutar fuente y permitir llamada sin categorías en LyP
async loadSecondaryWorkTypes() {
  const isLyP = (this.isLyPModeActive !== undefined && this.isLyPModeActive !== null)
    ? !!this.isLyPModeActive
    : !!this.headerData?.isLyPModeActive;

  // Comportamiento actual para modo regular (no LyP):
  if (!isLyP && !this.selectedSecondaryCategories?.length) {
    this.allRows = [];
    this.computeDisplay();
    return;
  }

  this.isLoading = true;
  try {
    const fn = isLyP ? getSecondaryWorkTypesRepair : getSecondaryWorkTypes;
    // En LyP permitimos [] para que el Apex de Reparación ejecute la limpieza
    const categorias = isLyP ? (this.selectedSecondaryCategories || []) : this.selectedSecondaryCategories;

    const data = await fn({
      categorias,
      assetModel: this.assetModel,
      workOrderId: this.workOrderId
    });

    const list = Array.isArray(data)
      ? data
      : (data?.items || data?.workTypes || data?.trabajos || data?.records || []);

    const rows = (list || []).map((r, i) => ({
      rowKey: r?.Id || r?.WorkTypeId || r?.id || `rk-${i}`,
      Id: r?.Id || r?.WorkTypeId,
      Name: r?.Name || r?.nombre || '',
      EstimatedDuration: Number(r?.EstimatedDuration || r?.duracion || 0),
      OperationNumber: r?.OperationNumber || r?.NoOperacion__c || '',
      Description: r?.Description || r?.descripcion || '',
      preselected: !!(r?.selected || r?.isSelected)
    }));

    this.allRows = rows;
    this.selectedRowKeys = rows.filter(r => r.preselected).map(r => r.rowKey);
    this.computeDisplay();
  } catch (e) {
    this.toast('Error', this.errorMessage(e), 'error');
  } finally {
    this.isLoading = false;
  }
}


  // ===== UI handlers =====
  onSecondaryCategoriesChange(e) {
    this.selectedSecondaryCategories = e?.detail?.value || [];
    this.selectedRowKeys = [];
    this.loadSecondaryWorkTypes();
  }

  onSearchChange(e) {
    this.searchTerm = e?.detail?.value ?? e?.target?.value ?? '';
    this.computeDisplay();
  }
  onToggleOnlySelected() {
    this.showOnlySelected = !this.showOnlySelected;
    this.computeDisplay();
  }
  onRowSelection(e) {
    const rows = e?.detail?.selectedRows || [];
    this.selectedRowKeys = rows.map(r => r.rowKey);
  }

  // ===== Filtro/derivados =====
  computeDisplay() {
    const term = (this.searchTerm || '').toLowerCase();
    let base = [...this.allRows];
    if (term) {
      base = base.filter(r =>
        [r.Name, r.OperationNumber, r.Description]
          .filter(Boolean).some(v => String(v).toLowerCase().includes(term))
      );
    }
    if (this.showOnlySelected) base = base.filter(r => this.selectedRowKeys.includes(r.rowKey));
    this.displayRows = base.map(r => ({ ...r }));
  }

  get toggleButtonLabel() { return this.showOnlySelected ? 'Mostrar Todos' : 'Mostrar Solo Seleccionados'; }
  get selectedCount() { return this.selectedRowKeys.length; }
  get hasHeader() { return !!this.headerData; }
  get isEmpty() { return !this.isLoading && (!this.displayRows || this.displayRows.length === 0); }

  // ===== Navegación / guardado =====
  @api attemptPrevious() {
    // Mantiene contrato: el container ya escucha 'previous'
    this.dispatchEvent(new CustomEvent('previous'));
}
@api async attemptNext() {
    // 1) Si el componente ya tiene un método 'handleNext' (versión previa), reutilízalo.
    if (typeof this.handleNext === 'function') {
        return this.handleNext();
    }
  }
// CHG-014: Step 2 opcional — avanzar aunque no haya seleccionados
async handleNext() {
  const ids = this.allRows
    .filter(r => this.selectedRowKeys.includes(r.rowKey))
    .map(r => r.Id)
    .filter(Boolean);

  // Si NO hay seleccionados: no guardar, solo avanzar
  if (ids.length === 0) {
    this.dispatchEvent(new CustomEvent('next', { detail: { saved: false, count: 0 } }));
    return;
  }

  // Si hay seleccionados: guardar y avanzar como hoy
  this.isSaving = true;
  try {
    const result = await sendTrabajosSecundarios({
      workOrderId: this.workOrderId,
      workTypeIds: ids
    });
    // ⬇️ NUEVO: si Apex reporta falta de inventario, no avanzar y mostrar modal
    if (result?.status === 'INSUFFICIENT_INVENTORY') {
      this.dispatchEvent(new CustomEvent('showinventory', {
        detail: {
          insufficient: result.insufficientInventory || [],
          otherWarehouses: result.inventoryOtherWarehouses || []
        }
      }));
      // No avanzar: esperar a que el usuario cierre el modal
      return;
    }
    if (result.hasRepeatedProducts){
      this.toast('Productos repetidos', 'Hay productos que se repiten entre los trabajos a realizar y/o adicionales.', 'info');  
    }
    // (mantén cualquier lógica adicional que tuvieras con result, toasts, etc.)
    this.dispatchEvent(new CustomEvent('next', { detail: { saved: true, count: ids.length } }));
  } catch (e) {
    this.toast('Error', this.errorMessage(e), 'error');
  } finally {
    this.isSaving = false;
  }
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