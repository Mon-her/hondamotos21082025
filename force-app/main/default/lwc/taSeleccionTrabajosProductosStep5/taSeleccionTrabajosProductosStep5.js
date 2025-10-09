import { LightningElement, api, track, wire } from 'lwc';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';

// Apex
import getWorkOrderSummaryData from '@salesforce/apex/TA_SeleccionTrabajosProductos.getWorkOrderSummaryData';
import updateWorkOrderStatus from '@salesforce/apex/TA_SeleccionTrabajosProductos.updateWorkOrderStatus';
import getInitialData from '@salesforce/apex/TA_SeleccionTrabajosProductos.getInitialData';

// UI API: Status (wire) + refresh
import { getRecord, getFieldValue } from 'lightning/uiRecordApi';
import { refreshApex } from '@salesforce/apex';
import STATUS_FIELD from '@salesforce/schema/WorkOrder.Status';

export default class TaSeleccionTrabajosProductosStep5 extends LightningElement {
    // ===== API =====
    @api workOrderId;
    @api isRepuestosMode = false;   // no inicializar a true (LWC1503)
    @api headerData;                 // opcional
    @api seeGoWOButton = false;      // botón “Ver Orden de Trabajo”

    // ===== Estado =====
    @track isBusy = false;
    @track summary = {
        mainWorkType: null,
        trabajosSecundariosList: [],
        campaignWorkTypes: [],
        products: [],
        totals: { totalDuration: 0, totalCost: 0 }
    };

    // ===== Columnas para las tablas =====
    mainColumns = [
        { label: 'Nombre', fieldName: 'Name', type: 'text', wrapText: true },
        { label: 'Duración (mins)', fieldName: 'EstimatedDuration', type: 'number' },
        { label: 'No. Operación', fieldName: 'OperationNumber', type: 'text' },
        { label: 'Descripción', fieldName: 'Description', type: 'text', wrapText: true }
    ];
    /*secColumns = [
        { label: 'Nombre', fieldName: 'Name', type: 'text', wrapText: true },
        { label: 'Duración (mins)', fieldName: 'EstimatedDuration', type: 'number' },
        { label: 'No. Operación', fieldName: 'OperationNumber', type: 'text' },
        { label: 'Descripción', fieldName: 'Description', type: 'text', wrapText: true }
    ];*/
    secColumns = [
        { label: 'Tipo de Trabajo', fieldName: 'workTypeName', type: 'text' },
        { label: 'Duración', fieldName: 'duration', type: 'number' },
        { label: 'Tipo Duración', fieldName: 'durationType', type: 'text' }
    ];

    productColumns = [
        { label: 'Producto', fieldName: 'Producto', type: 'text', wrapText: true },
        { label: 'Referencia', fieldName: 'Referencia', type: 'text' },
        { label: 'Cantidad', fieldName: 'Cantidad', type: 'number' },
        { label: 'Costo', fieldName: 'Costo', type: 'currency' }
    ];

    // ===== Wire: Status fiable para el encabezado =====
    _wiredStatus;
    @wire(getRecord, { recordId: '$workOrderId', fields: [STATUS_FIELD] })
    wiredStatus(result) {
        this._wiredStatus = result;
        const { data } = result || {};
        if (data) {
            const st = getFieldValue(data, STATUS_FIELD);
            this.headerData = { ...(this.headerData || {}), preOtStatus: st || this.headerData?.preOtStatus || '' };
        }
    }

    connectedCallback() {
        if (this.workOrderId) { this.initialize(); }
    }

    @api
    async initialize() {
        // Si el contenedor no pasó encabezado, lo armamos con getInitialData
        if (!this.headerData) {
            try {
                const init = await getInitialData({ workOrderId: this.workOrderId });
                this.headerData = this.buildHeader(init);
            } catch (e) { /* no bloquea */ }
        }
        await this.refreshStatusFromWire();
        await this.loadSummary();
    }

    // ===== Getters de datos para las tablas =====
    get title() { return this.isRepuestosMode ? 'Resumen - Enviar cotización' : 'Resumen - Aprobar temporalmente'; }
    get finalizeLabel() { return this.isRepuestosMode ? 'Enviar a cotización' : 'Aprobar temporalmente'; }
    get hasHeader() { return !!this.headerData; }

    get mainWorkTypeRows() {
        return this.summary?.mainWorkType ? [this.summary.mainWorkType] : [];
    }
    get secondaryRows() {
        return Array.isArray(this.summary?.trabajosSecundariosList) ? this.summary.trabajosSecundariosList : [];
    }
    get campaignRows() {
        return Array.isArray(this.summary?.campaignWorkTypes) ? this.summary.campaignWorkTypes : [];
    }
    get productRows() {
        const list = Array.isArray(this.summary?.products) ? this.summary.products : [];
        // asegurar key
        return list.map((r, i) => ({ rowKey: r.rowKey || r.Referencia || r.productCode || `p-${i}`, ...r }));
    }
    get totals() {
        return this.summary?.totals || { totalDuration: 0, totalCost: 0 };
    }

    // ===== Carga de Resumen =====
    async loadSummary() {
        try {
            const data = await getWorkOrderSummaryData({ workOrderId: this.workOrderId });
            console.log('data',data);
            this.summary = this.normalizeSummary(data || {});
            console.log('this.summary',JSON.stringify(this.summary) );
            console.log('this.summary.trabajosSecundariosList',JSON.stringify(this.summary.trabajosSecundariosList) );
        } catch (e) {
            this.toast('Error', this.errorMessage(e), 'error');
        }
    }

    normalizeSummary(d) {
        // Productos (soporta nombres alternos o productos derivados de trabajos)
        let products = [];
        const workTypesWithProducts =
            Array.isArray(d.workTypesWithProducts) ? d.workTypesWithProducts :
            Array.isArray(d.trabajosConProductos) ? d.trabajosConProductos : [];

        if (Array.isArray(d.products) && d.products.length) { products = d.products; }
        else if (Array.isArray(d.productosAdicionales) && d.productosAdicionales.length) { products = d.productosAdicionales; }
        else if (workTypesWithProducts.length) {
            products = workTypesWithProducts.map(r => ({
                productName: r.productName,
                productCode: r.productCode,
                quantity: r.quantity,
                price: r.price,
                // alias para la tabla visible
                Producto: r.productName,
                Referencia: r.productCode,
                Cantidad: r.quantity,
                Costo: r.price
            }));
        }


        const allWorkTypes = d.trabajosSecundariosList;
        d.trabajosSecundariosList = allWorkTypes
        .filter(item => item.productoAdicional__c == null)
        .map(item => ({
            Id: item.Id,
            workTypeName: item.nombreTipoTrabajo__c,
            productName: '',
            productCode: '',
            quantity: 0,
            inventoryAvailable: 0,
            price: 0,
            duration: item.Duracion__c,
            durationType: item.tipoDuracion__c
        }));


        return {
            mainWorkType: d.mainWorkType || null,
            trabajosSecundariosList: Array.isArray(d.trabajosSecundariosList) ? d.trabajosSecundariosList : [],
            campaignWorkTypes: Array.isArray(d.campaignWorkTypes) ? d.campaignWorkTypes : [],
            products,
            totals: { totalDuration: Number(d?.totals?.totalDuration) || 0, totalCost: Number(d?.totals?.totalCost) || 0 }
        };
    }

    buildHeader(init) {
        const wo = init?.workOrder || {};
        const asset = init?.asset || {};
        return {
            preOtNumber: wo.WorkOrderNumber,
            preOtStatus: wo.Status, // si viene vacío, lo completa el wire
            isPriority: (wo.attentionPriority__c ? 'Sí' : 'No'),
            workOrderClass: wo.claseOT__c || wo.WorkType?.Name,
            serviceCategory: wo.categoriaServicio__c,
            vehicleName: asset?.Name,
            modelLine: asset?.Modelo__c || asset?.ProductCode,
            tallerName: init?.taller?.Name || ''
        };
    }

    // ===== Status: refresh correcto usando el wire =====
    async refreshStatusFromWire() {
        if (!this._wiredStatus) return;
        try { await refreshApex(this._wiredStatus); } catch (e) { /* no bloquea */ }
        const st = this._wiredStatus?.data ? getFieldValue(this._wiredStatus.data, STATUS_FIELD) : this.headerData?.preOtStatus;
        this.headerData = { ...(this.headerData || {}), preOtStatus: st || '' };
    }

    // ===== Acciones de la botonera =====
    handlePrevious() { this.dispatchEvent(new CustomEvent('previous')); }
    gotoWorkOrder() { this.dispatchEvent(new CustomEvent('gotoworkorder')); }
    gotoEvidencias() { this.dispatchEvent(new CustomEvent('gotoevidencias')); }

    // ===== Finalizar (firma correcta del Apex) =====
    async handleFinalize() {
        this.isBusy = true;
        try {
            // Apex espera newStatus (String)
            const newStatus = this.isRepuestosMode ? 'Cotización' : 'Aprobado temporal';
            const result = await updateWorkOrderStatus({
                workOrderId: this.workOrderId,
                newStatus
            });

            await this.refreshStatusFromWire();
            await this.loadSummary();

            this.toast('Éxito', this.isRepuestosMode ? 'OT enviada a cotización' : 'OT aprobada temporalmente', 'success');
            this.dispatchEvent(new CustomEvent('done', { detail: { result, isRepuestosMode: this.isRepuestosMode } }));
        } catch (e) {
            this.toast('Error', this.errorMessage(e), 'error');
        } finally {
            this.isBusy = false;
        }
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