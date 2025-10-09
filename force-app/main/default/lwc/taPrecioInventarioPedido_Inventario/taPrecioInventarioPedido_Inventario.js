// CHG-027 | Inventario — auto-run estable + manejo explícito de códigos + diagnóstico
import { LightningElement, api, track } from 'lwc';
import consultarInventarioAura from '@salesforce/apex/TA_ConsultarInventarioPedidoUNOEE.consultarInventarioAura';

const DEBUG = false; // ← pon en false cuando termines de probar

export default class TaPrecioInventarioPedido_Inventario extends LightningElement {
    // ===== Props con setters (@api) =====
    _orderId;
    _warehouseCode;
    _autoRunDone = false;

    @api
    get orderId() { return this._orderId; }
    set orderId(v) {
        const changed = v && v !== this._orderId;
        this._orderId = v;
        if (changed) this._resetForNewOrder();
        this._tryAutoRun();
    }

    @api
    get warehouseCode() { return this._warehouseCode; }
    set warehouseCode(v) {
        this._warehouseCode = v;
        this._tryAutoRun();
    }

    // ===== Estado UI =====
    @track loading = false;
    @track errorMessage;
    @track allInStock = false;
    @track missingRows = [];
    @track otherWarehouses = [];

    // Diagnóstico
    ran = false;
    statusCode;
    statusMessage;
    rawResult; // string

    // ===== Columnas =====
    missingColumns = [
        { label: 'Referencia',         fieldName: 'referencia',         type: 'text',  wrapText: true },
        { label: 'Producto',           fieldName: 'productName',        type: 'text',  wrapText: true },
        { label: 'Cant. Pedida',       fieldName: 'cantidadRequerida',  type: 'number' },
        { label: 'Disponible',         fieldName: 'cantidadDisponible', type: 'number' },
        { label: 'Mensaje',            fieldName: 'message',            type: 'text',  wrapText: true }
    ];
    otherWhColumns = [
        { label: 'Producto',           fieldName: 'productName',        type: 'text',  wrapText: true },
        { label: 'Disponible',         fieldName: 'cantidadDisponible', type: 'number' },
        { label: 'Bodega',             fieldName: 'bodega',             type: 'text' }
    ];

    // ===== Derivados =====
    get hasMissing()         { return this.missingRows.length > 0; }
    get hasOtherWarehouses() { return this.otherWarehouses.length > 0; }
    get showEmptyState()     { return this.ran && !this.loading && !this.errorMessage && !this.hasMissing && !this.hasOtherWarehouses && !this.allInStock; }
    get showDiag()           { return DEBUG && this.ran && !this.loading; }

    // ===== Ciclo de vida =====
    _resetForNewOrder() {
        this._autoRunDone = false;
        this.loading = false;
        this.errorMessage = undefined;
        this.allInStock = false;
        this.missingRows = [];
        this.otherWarehouses = [];
        this.statusCode = undefined;
        this.statusMessage = undefined;
        this.rawResult = undefined;
        this.ran = false;
    }

    _tryAutoRun() {
        if (this._autoRunDone) return;
        if (this._orderId && this._warehouseCode && !this.loading) {
            this._autoRunDone = true;
            this.handleCheckInventory();
        }
    }

    @api runInventory() {
        if (!this._orderId || !this._warehouseCode || this.loading) return;
        this._autoRunDone = true;
        this.handleCheckInventory();
    }

    // ===== Normalización =====
    _pick(obj, candidates) {
        for (const k of candidates) {
            if (obj && obj[k] !== undefined && obj[k] !== null) return obj[k];
        }
        return null;
    }
    _normalizeMissing(list) {
        if (!Array.isArray(list)) return [];
        return list.map((r, i) => {
            const referencia         = this._pick(r, ['referencia','codigo','codigoProducto','productCode','codigo_producto']);
            const productName        = this._pick(r, ['productName','nombre','nombreProducto']);
            const cantidadRequerida  = Number(this._pick(r, ['cantidadRequerida','cantidadSolicitada','quantity','cantRequerida']));
            const cantidadDisponible = Number(this._pick(r, ['cantidadDisponible','disponible','availableQty','cantidad']));
            const message            = this._pick(r, ['message','mensaje','statusMessage','detalle']);
            return { id: referencia ? `${referencia}-${i}` : `row-${i}`, referencia, productName, cantidadRequerida, cantidadDisponible, message };
        });
    }
    _normalizeOtherWh(list) {
        if (!Array.isArray(list)) return [];
        return list.map((r, i) => {
            const productName        = this._pick(r, ['productName','nombre','nombreProducto']);
            const cantidadDisponible = Number(this._pick(r, ['cantidadDisponible','disponible','availableQty','cantidad']));
            const bodega             = this._pick(r, ['bodega','warehouse','codigoBodega','codigo_bodega']);
            return { id: `${productName || 'prod'}-${i}`, productName, cantidadDisponible, bodega };
        });
    }

    // ===== Acción principal =====
    async handleCheckInventory() {
        this.loading = true;
        this.errorMessage = undefined;
        this.statusCode = undefined;
        this.statusMessage = undefined;
        this.rawResult = undefined;
        try {
            if (!this._orderId || !this._warehouseCode) {
                this.errorMessage = 'Falta información: Pedido o Código de Bodega.';
                return;
            }
            const result = await consultarInventarioAura({ orderId: this._orderId, bodegaId: this._warehouseCode });
            this.ran = true;

            // Guardar crudo para diagnóstico
            try { this.rawResult = JSON.stringify(result); } catch (_e) { this.rawResult = '[object]'; }

            if (!result) {
                this.errorMessage = 'La clase no devolvió respuesta (null).';
                return;
            }

            // Respetar statusCode/statusMessage de la clase
            this.statusCode = result.statusCode;
            this.statusMessage = result.statusMessage;

            if (result.statusCode && String(result.statusCode) !== '200') {
                this.errorMessage = `UNOEE ${result.statusCode}: ${result.statusMessage || 'Error en consulta'}`;
                return;
            }

            // Mapear datos
            this.allInStock      = !!(result.hasEnoughInventory === true);
            this.missingRows     = this._normalizeMissing(result.insufficientInventoryList);
            this.otherWarehouses = this._normalizeOtherWh(result.productoInventarioOtrasBodegasList);

            // Si no hay filas y tampoco allInStock, alertar
            if (!this.allInStock && this.missingRows.length === 0 && this.otherWarehouses.length === 0) {
                this.errorMessage = 'La consulta devolvió 200 pero sin detalle de faltantes ni otras bodegas.';
            }

            // Avisar al contenedor
            this.dispatchEvent(new CustomEvent('inventorydone', { detail: { allInStock: this.allInStock } }));

        } catch (e) {
            this.ran = true;
            this.errorMessage = (e && e.body && e.body.message) ? e.body.message : 'Error al consultar inventario.';
        } finally {
            this.loading = false;
        }
    }
}