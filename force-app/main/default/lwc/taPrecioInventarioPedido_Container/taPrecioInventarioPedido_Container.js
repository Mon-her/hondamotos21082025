// CHG-026 | taPrecioInventarioPedido_Container.js — Cargar SOLO cuando recordId esté listo (web + FSL)
import { LightningElement, api } from 'lwc';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';
import { CloseActionScreenEvent } from 'lightning/actions';

// Lee parámetros UNOEE del Order (modo System)
import fetchOrderParamsByOrder from '@salesforce/apex/TA_ConsultarInventarioPedidoUNOEE.fetchOrderParamsByOrder';

export default class TaPrecioInventarioPedido_Container extends LightningElement {
    // recordId puede llegar después del constructor/connectedCallback. Usamos setter.
    _recordId;
    @api
    get recordId() { return this._recordId; }
    set recordId(v) {
        this._recordId = v;
        this._initIfReady(); // intenta inicializar apenas llegue un Id válido
    }

    // Estado del contenedor
    loading = true;
    errorMessage;

    // Datos para el hijo
    resolvedOrderId;
    warehouseCode;
    priceList;

    // Estado de inventario (para habilitar "Consultar precios")
    inventoryChecked = false;
    allInStock = false;

    // Control de arranque en FSL
    _initialized = false;
    _kickSent = false;
    _kickAttempts = 0;
    pricingRunning = false;

    // Inicializa sólo cuando hay recordId
    async _initIfReady() {
        if (this._initialized || !this._recordId) return;
        this._initialized = true;

        // Reset visual
        this.loading = true;
        this.errorMessage = undefined;
        this.resolvedOrderId = undefined;
        this.warehouseCode = undefined;
        this.priceList = undefined;

        try {
            const params = await fetchOrderParamsByOrder({ orderId: this._recordId });
            if (params && params.orderId) {
                this.resolvedOrderId = params.orderId;
                this.warehouseCode   = params.warehouseCode;
                this.priceList       = params.priceList;
            } else {
                this.errorMessage = 'No fue posible leer los parámetros del Pedido.';
            }
        } catch (e) {
            this.errorMessage = (e && e.body && e.body.message) ? e.body.message : 'Error al leer parámetros del Pedido.';
        } finally {
            this.loading = false;
            this._kickSent = false;
            this._kickAttempts = 0;
        }
    }

    renderedCallback() {
        if (this.readyForInventory && !this._kickSent) {
            this._kickChild();
        }
    }

    _kickChild() {
        const child = this.template.querySelector('c-ta-precio-inventario-pedido_-inventario');
        if (child && typeof child.runInventory === 'function') {
            this._kickSent = true;
            child.runInventory();
            return;
        }
        if (this._kickAttempts < 10) {
            this._kickAttempts += 1;
            // eslint-disable-next-line @lwc/lwc/no-async-operation
            setTimeout(() => this._kickChild(), 50);
        }
    }

    // Evento del hijo al terminar inventario
    handleInventoryDone(event) {
        const { allInStock } = event.detail || {};
        this.inventoryChecked = true;
        this.allInStock = !!allInStock;
    }

    get canRunPrices() {
        return this.inventoryChecked && this.allInStock && !!this.warehouseCode && !!this.priceList;
    }
    get disableRunPrices() { 
        return !this.canRunPrices || this.pricingRunning; 
    }

    // Sólo montamos el hijo cuando ya tenemos order + bodega
    get readyForInventory() {
        return !this.loading && !!this.resolvedOrderId && !!this.warehouseCode;
    }

    // ejecutar el subcomponente de precios
    async handleRunPrices() {
        if (!this.canRunPrices || this.pricingRunning) return;
        this.pricingRunning = true;
        try {
            const priceComp = this.template.querySelector('c-ta-precio-inventario-pedido_-precios');
            if (priceComp && typeof priceComp.runPrices === 'function') {
                // (opcional) refuerza props por si el child aún no se ligó
                priceComp.orderId = this.resolvedOrderId;
                priceComp.warehouseCode = this.warehouseCode;
                priceComp.priceList = this.priceList;

                await priceComp.runPrices();
            } else {
                this.dispatchEvent(new ShowToastEvent({
                    title: 'No disponible',
                    message: 'El componente de precios no está disponible.',
                    variant: 'error'
                }));
            }
        } finally {
            this.pricingRunning = false;
        }
    }
    // handler de resultado de precios
    handlePricesDone(event) {
        const { ok, statusCode, statusMessage, updatedCount } = event.detail || {};
        if (ok) {
            const msg = updatedCount !== undefined
                ? `Precios actualizados (${updatedCount} líneas).`
                : 'Precios actualizados correctamente.';
            this.dispatchEvent(new ShowToastEvent({ title: 'Éxito', message: msg, variant: 'success' }));
            // Si quieres cerrar automáticamente:
            // this.dispatchEvent(new CloseActionScreenEvent());
        } else {
            this.dispatchEvent(new ShowToastEvent({
                title: `Error ${statusCode || ''}`.trim(),
                message: statusMessage || 'No fue posible actualizar precios.',
                variant: 'error',
                mode: 'sticky'
            }));
        }
    }


    handleFinish() {
        this.dispatchEvent(new CloseActionScreenEvent());
    }
}