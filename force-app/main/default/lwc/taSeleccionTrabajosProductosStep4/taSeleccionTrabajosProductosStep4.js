import { LightningElement, api, track } from 'lwc';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';

// Apex
import getInitialData from '@salesforce/apex/TA_SeleccionTrabajosProductos.getInitialData';
import getSecondaryWorkTypesCampaigns from '@salesforce/apex/TA_SeleccionTrabajosProductos.getSecondaryWorkTypesCampaigns';
import sendTrabajosSecundarios from '@salesforce/apex/TA_SeleccionTrabajosProductos.sendTrabajosSecundarios';
import createTaskRejectingCampaigns from '@salesforce/apex/TA_SeleccionTrabajosProductos.createTaskRejectingCampaigns';

export default class TaSeleccionTrabajosProductosStep4 extends LightningElement {
    // ===== API =====
    @api workOrderId;     // requerido
    @api headerData;      // opcional

    // ===== Estado =====
    @track isLoading = false;
    @track isSaving = false;

    // Campañas
    @track campaignVehicles = []; // [{Id, Name, ...}]
    @track selectedCampaignVehicleId;

    // Tabla y filtros
    @track allRows = [];
    @track displayRows = [];
    @track selectedRows = []; // rowKeys
    @track selectedCount = 0;

    @track searchTerm = '';
    @track showOnlySelected = false;

    columns = [
        { label: 'Nombre', fieldName: 'Name', type: 'text', wrapText: true, initialWidth: 260 },
        { label: 'Duración (mins)', fieldName: 'EstimatedDuration', type: 'number', initialWidth: 160 },
        { label: 'No. Operación', fieldName: 'OperationNumber', type: 'text', initialWidth: 160 },
        { label: 'Descripción', fieldName: 'Description', type: 'text', wrapText: true }
    ];

    // ===== Lifecycle =====
    connectedCallback() { if (this.workOrderId) { this.initialize(); } }

    @api async initialize() {
        await this.loadHeaderAndCampaigns();
        if (this.hasCampaignVehicles) {
            await this.loadCampaignWorkTypes();
        }
    }

    // ===== Loads =====
    async loadHeaderAndCampaigns() {
        if (!this.workOrderId) return;
        this.isLoading = true;
        try {
            const init = await getInitialData({ workOrderId: this.workOrderId });
            // Header opcional
            if (!this.headerData) {
                const wo = init?.workOrder || {};
                const asset = init?.asset || {};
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
            // Campañas
            const vehicles = Array.isArray(init?.campaignVehicles) ? init.campaignVehicles : [];
            this.campaignVehicles = vehicles.map((v, i) => ({
                Id: v?.Id || v?.id || `cv-${i}`,
                Name: v?.Name || v?.nombre || v?.VehicleName__c || v?.Descripcion__c || `Campaña ${i+1}`,
                __raw: v
            }));
            if (!this.selectedCampaignVehicleId && this.campaignVehicles.length) {
                this.selectedCampaignVehicleId = this.campaignVehicles[0].Id;
            }
        } catch (e) {
            this.toast('Error', this.errorMessage(e), 'error');
        } finally { this.isLoading = false; }
    }

    async loadCampaignWorkTypes() {
        if (!this.workOrderId) return;
        this.isLoading = true;
        try {
            // Si tu Apex acepta filtrar por vehículo de campaña, descomenta el segundo parámetro
            // const list = await getSecondaryWorkTypesCampaigns({ workOrderId: this.workOrderId, campaignVehicleId: this.selectedCampaignVehicleId });
            const list = await getSecondaryWorkTypesCampaigns({ workOrderId: this.workOrderId });
            this.allRows = this.normalize(list);
            this.syncSelectedFromFlag();
            this.computeDisplay();
        } catch (e) {
            this.toast('Error', this.errorMessage(e), 'error');
        } finally { this.isLoading = false; }
    }

    // ===== Normalizadores =====
    normalize(list = []) {
        return (list || []).map((r, i) => ({
            rowKey: r?.Id || r?.id || `rk-${i}`,
            Id: r?.Id || r?.id || null,
            Name: r?.Name || r?.nombre || r?.workTypeName || '',
            EstimatedDuration: Number(r?.EstimatedDuration || r?.duracion || 0),
            OperationNumber: r?.OperationNumber || r?.noOperacion || '',
            Description: r?.Description || r?.descripcion || '',
            selected: Boolean(r?.selected || r?.isSelected || r?.seleccionado || r?.enOT)
        }));
    }

    // ===== Getters =====
    get hasHeader() { return !!this.headerData; }
    get hasCampaignVehicles() { return (this.campaignVehicles || []).length > 0; }
    get campaignVehicleOptions() {
        return (this.campaignVehicles || []).map(v => ({ label: v.Name, value: v.Id }));
    }
    get toggleButtonLabel() { return this.showOnlySelected ? 'Mostrar Todos' : 'Mostrar Solo Seleccionados'; }
    get disableNext() { return !(this.allRows || []).some(r => r.selected); }

    // ===== UI Handlers =====
    handleCampaignVehicleChange(e) {
        this.selectedCampaignVehicleId = e?.detail?.value;
        this.loadCampaignWorkTypes();
    }

    onSearchInput(e) {
        this.searchTerm = e?.detail?.value ?? e?.target?.value ?? '';
        this.computeDisplay();
    }

    onToggleOnlySelected() {
        this.showOnlySelected = !this.showOnlySelected;
        this.computeDisplay();
    }

    onRowSelection(event) {
        const rows = Array.isArray(event?.detail?.selectedRows) ? event.detail.selectedRows : [];
        const keys = new Set(rows.map(r => r.rowKey ?? r.Id ?? r.id).filter(Boolean));
        this.allRows = this.allRows.map(r => ({ ...r, selected: keys.has(r.rowKey) }));
        this.syncSelectedFromFlag();
        this.computeDisplay();
    }

    syncSelectedFromFlag() {
        this.selectedRows = this.allRows.filter(r => r.selected).map(r => r.rowKey);
        this.selectedCount = this.selectedRows.length;
    }

    computeDisplay() {
        const term = (this.searchTerm || '').toLowerCase();
        let base = [...this.allRows];
        if (term) {
            base = base.filter(r => [r.Name, r.OperationNumber, r.Description]
                .filter(Boolean)
                .some(v => String(v).toLowerCase().includes(term)));
        }
        if (this.showOnlySelected) base = base.filter(r => r.selected);
        this.displayRows = base.map(r => ({ ...r }));
    }

    // ===== Navegación / Acciones =====
    handlePrevious() { this.dispatchEvent(new CustomEvent('previous')); }

    async handleNext() {
        const ids = this.allRows.filter(r => r.selected).map(r => r.Id).filter(Boolean);
        if (!ids.length) {
            this.toast('Error', 'Seleccione al menos un trabajo de campaña', 'error');
            return;
        }
        this.isSaving = true;
        try {
            const result = await sendTrabajosSecundarios({ workOrderId: this.workOrderId, workTypeIds: ids });
            if (result?.isSuccess) {
                this.toast('Éxito', 'Trabajos de campaña guardados', 'success');
                this.dispatchEvent(new CustomEvent('next', { detail: { saved: true, workTypeIds: ids } }));
            } else if (result?.status === 'INSUFFICIENT_INVENTORY') {
                // Deja al contenedor mostrar modal transversal
                this.dispatchEvent(new CustomEvent('showinventory', {
                    detail: { insufficient: result.insufficientInventory || [], otherWarehouses: result.inventoryOtherWarehouses || [] }
                }));
            } else {
                this.toast('Aviso', result?.status || 'Operación completada con observaciones', 'warning');
            }
        } catch (e) {
            this.toast('Error', this.errorMessage(e), 'error');
        } finally { this.isSaving = false; }
    }

    async handleRejectCampaigns() {
        this.isSaving = true;
        try {
            const result = await createTaskRejectingCampaigns({ workOrderId: this.workOrderId });
            if (result?.isSuccess) {
                this.toast('Éxito', 'Se registró la tarea rechazando campañas', 'success');
                this.dispatchEvent(new CustomEvent('reject', { detail: { saved: true } }));
            } else {
                this.toast('Aviso', result?.status || 'No fue posible registrar el rechazo', 'warning');
            }
        } catch (e) {
            this.toast('Error', this.errorMessage(e), 'error');
        } finally { this.isSaving = false; }
    }
    get disableRejectButton() {
    return this.isSaving || this.isLoading;
}
get disableNextButton() {
    return this.isSaving || this.disableNext;
}

    // ===== Utilidades =====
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