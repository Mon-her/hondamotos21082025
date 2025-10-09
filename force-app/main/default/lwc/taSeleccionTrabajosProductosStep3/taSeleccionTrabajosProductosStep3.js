import { LightningElement, api, track } from 'lwc';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';

// Apex
import getInitialData from '@salesforce/apex/TA_SeleccionTrabajosProductos.getInitialData';
import getProducts from '@salesforce/apex/TA_SeleccionTrabajosProductos.getProducts';
import sendProductosAdicionales from '@salesforce/apex/TA_SeleccionTrabajosProductos.sendProductosAdicionales';

export default class TaSeleccionTrabajosProductosStep3 extends LightningElement {
    // ===== API =====
    @api workOrderId;   // requerido
    @api headerData;    // opcional

    // ===== Estado =====
    @track isLoading = false;
    @track isSaving = false;

    // Data
    @track allRows = [];
    @track displayRows = [];

    // Edición inline (controla la visibilidad del botón Save del datatable)
    @track draftValues = [];

    // Filtros/UI
    @track searchTerm = '';
    @track showOnlySelected = false;
    @track selectedCount = 0;

    // Seguimiento de guardados (para no llamar Apex innecesariamente)
    _lastSavedKeys = new Set();
    _saveTimer;

    // Columnas (responsivas)
    columns = [
        { label: 'Código', fieldName: 'ProductCode', type: 'text', initialWidth: 140, wrapText: true },
        { label: 'Producto', fieldName: 'Name', type: 'text', wrapText: true, initialWidth: 240 },
        { label: 'Descripción', fieldName: 'Description', type: 'text', wrapText: true, initialWidth: 320 },
        {
            label: 'Cantidad',
            fieldName: 'quantity',
            type: 'number',
            editable: true,
            initialWidth: 120,
            typeAttributes: { minimumFractionDigits: 0, maximumFractionDigits: 0 }
        }
    ];

    // ===== Lifecycle =====
    connectedCallback() { this.initialize(); }

    async initialize() {
        if (!this.workOrderId) return;
        await this.loadHeaderIfNeeded();
        await this.loadProducts();
    }

    async loadHeaderIfNeeded() {
        if (this.headerData) return;
        try {
            const init = await getInitialData({ workOrderId: this.workOrderId });
            const wo = init?.workOrder || {};
            const asset = init?.asset || {};
            this.headerData = {
                preOtNumber: wo.WorkOrderNumber,
                preOtStatus: wo.Status,
                serviceCategory: wo.categoriaServicio__c,
                vehicleName: asset?.Name,
                modelLine: asset?.Modelo__c || asset?.ProductCode
            };
        } catch (e) { /* header opcional */ }
    }

    // ===== Carga y normalización =====
    async loadProducts() {
        this.isLoading = true;
        try {
            const data = await getProducts({ workOrderId: this.workOrderId });
            this.allRows = this.normalizeProducts(data);
            this._lastSavedKeys = new Set(
                this.allRows.filter(r => Number(r.quantity) > 0).map(r => r.rowKey)
            );
            this.updateSelectedCount();
            this.computeDisplay();
        } catch (e) {
            this.toast('Error', this.errorMessage(e), 'error');
        } finally { this.isLoading = false; }
    }

    normalizeProducts(data) {
        const list = data?.products || data?.productos || data?.productosAdicionales ||
                     data?.productList || data?.items || data || [];
        return (list || []).map((r, i) => {
            const rowKey = r?.Id || r?.Product2Id || r?.ProductId || r?.id || r?.productId || `rk-${i}`;
            const qty = Number(r?.quantity || r?.Cantidad__c || r?.qty || 0) || 0;
            return {
                rowKey,
                Id: r?.Id || null, // productId de la línea, si lo traen
                Product2Id: r?.Product2Id || r?.ProductId || null,
                Name: r?.Name || r?.productName || '',
                ProductCode: r?.ProductCode || r?.codigo || '',
                Description: r?.Description || r?.descripcion || '',
                quantity: qty
            };
        });
    }

    // ===== Filtros/UI =====
    onSearchInput(e) {
        this.searchTerm = e?.detail?.value ?? e?.target?.value ?? '';
        this.computeDisplay();
    }

    onToggleOnlySelected() {
        this.showOnlySelected = !this.showOnlySelected;
        this.computeDisplay();
    }

    get toggleButtonLabel() { return this.showOnlySelected ? 'Mostrar Todos' : 'Mostrar Solo Seleccionados'; }
    get hasHeader() { return !!this.headerData; }

    computeDisplay() {
        const term = (this.searchTerm || '').toLowerCase();
        let base = [...this.allRows];
        if (term) {
            base = base.filter(r => [r.ProductCode, r.Name, r.Description]
                .filter(Boolean).some(v => String(v).toLowerCase().includes(term)));
        }
        if (this.showOnlySelected) base = base.filter(r => (Number(r.quantity) || 0) > 0);
        this.displayRows = base.map(r => ({ ...r }));
    }

    updateSelectedCount() {
        this.selectedCount = this.allRows.filter(r => (Number(r.quantity) || 0) > 0).length;
    }

    // ===== Inline edit → autosave =====
    onCellChange(event) {
        const drafts = event?.detail?.draftValues || [];

        // Aplicamos al modelo base
        drafts.forEach(d => {
            const key = d.rowKey;
            const qty = Number(d.quantity);
            const idx = this.allRows.findIndex(r => r.rowKey === key);
            if (idx > -1) {
                this.allRows[idx] = { ...this.allRows[idx], quantity: isNaN(qty) ? 0 : qty };
            }
        });

        // Limpiamos los drafts para que NO aparezca el botón Save/Cancel del datatable
        this.draftValues = [];

        // Recalcular y mostrar
        this.updateSelectedCount();
        this.computeDisplay();

        // Guardado automático (debounced)
        this.autoSaveDebounced();
    }

    autoSaveDebounced() {
        if (this._saveTimer) {
            clearTimeout(this._saveTimer);
        }
        this._saveTimer = setTimeout(() => this.persistSelection(), 600);
    }

    setsAreEqual(a, b) {
        if (a.size !== b.size) return false;
        for (const v of a) if (!b.has(v)) return false;
        return true;
    }

    buildPayloadFromSelection() {
        return this.allRows
            .filter(r => (Number(r.quantity) || 0) > 0)
            .map(r => ({
                productId: r.Id || r.Product2Id,
                quantity: Number(r.quantity),
                productCode: r.ProductCode || r.codigoProducto || ''
            }));
    }

    async persistSelection(force = false) {
        const selectedSet = new Set(
            this.allRows.filter(r => Number(r.quantity) > 0).map(r => r.rowKey)
        );
        const changed = force || !this.setsAreEqual(selectedSet, this._lastSavedKeys);

        if (!changed) return;

        const productsToSend = this.buildPayloadFromSelection();

        // Nota: Si la lista está vacía no es error. Dejamos al Apex decidir si limpia server-side.
        this.isSaving = true;
        try {
            const result = await sendProductosAdicionales({
                workOrderId: this.workOrderId,
                products: productsToSend,
                modoRepuestos: false
            });

            if (result?.isSuccess) {
                this._lastSavedKeys = selectedSet;
            } else if (result?.status === 'INSUFFICIENT_INVENTORY') {
                this.dispatchEvent(new CustomEvent('showinventory', {
                    detail: {
                        insufficient: result.insufficientInventory || [],
                        otherWarehouses: result.inventoryOtherWarehouses || []
                    }
                }));
            } else if (result?.status) {
                this.toast('Aviso', result.status, 'warning');
            }
        } catch (e) {
            this.toast('Error', this.errorMessage(e), 'error');
        } finally {
            this.isSaving = false;
        }
    }

    // ===== Navegación / Guardado en "Siguiente" =====
    @api handlePrevious() { this.dispatchEvent(new CustomEvent('previous')); }

   @api async handleNext() {
        // Si hay un autosave pendiente, lo forzamos antes de avanzar
        if (this._saveTimer) {
            clearTimeout(this._saveTimer);
            this._saveTimer = null;
            await this.persistSelection(true);
        }
        // Paso opcional: si no hay productos, simplemente continuar
        this.dispatchEvent(new CustomEvent('next', {
            detail: { saved: this.selectedCount > 0, count: this.selectedCount }
        }));
    }

    // ===== Utilidades =====
    toast(title, message, variant) {
        this.dispatchEvent(new ShowToastEvent({ title, message, variant }));
    }
    errorMessage(error) {
        try {
            if (error?.body?.message) return error.body.message;
            if (error?.body?.exceptionType) return `${error.body.exceptionType}: ${error.body.message}`;
            if (typeof error === 'string') return error;
            return JSON.stringify(error, Object.getOwnPropertyNames(error));
        } catch (e) { return 'Unknown error occurred'; }
    }
}