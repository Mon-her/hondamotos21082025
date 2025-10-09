// CHG-031 | taPrecioInventarioPedido_Precios.js — nombres de parámetros correctos + mejor manejo de error
import { LightningElement, api, track } from 'lwc';
import consultarPreciosAura from '@salesforce/apex/TA_ConsultaPreciosPedido.consultarPreciosAura';

const DEBUG = false; // pon en false para producción

export default class TaPrecioInventarioPedido_Precios extends LightningElement {
    @api orderId;        // Pedido
    @api warehouseCode;  // codigoBodega__c (string)
    @api priceList;      // listaPrecioUNOEE__c (API value)

    @track loading = false;
    @track statusCode;
    @track statusMessage;
    @track rawResult;
    @track updatedCount;
    @track errorMessage;

    @api async runPrices() {
        this.errorMessage = undefined;
        this.statusCode = undefined;
        this.statusMessage = undefined;
        this.rawResult = undefined;
        this.updatedCount = undefined;

        if (!this.orderId || !this.priceList) {
            this.errorMessage = 'Faltan parámetros: Pedido o Lista de Precios.';
            return;
        }

        this.loading = true;
        try {
            // ⚠️ NOMBRES EXACTOS como en Apex: (recordId, Warehouse, PriceList)
            const result = await consultarPreciosAura({
                recordId: this.orderId,
                Warehouse: this.warehouseCode,
                PriceList: this.priceList
            });

            try { this.rawResult = JSON.stringify(result); } catch (e) { this.rawResult = '[object]'; }

            this.statusCode = result?.statusCode ? String(result.statusCode) : undefined;
            this.statusMessage = result?.statusMessage;

            this.updatedCount = (result?.updatedCount !== undefined) ? result.updatedCount : undefined;

            this.dispatchEvent(new CustomEvent('pricesdone', {
                detail: {
                    ok: this.statusCode === '200',
                    statusCode: this.statusCode,
                    statusMessage: this.statusMessage,
                    updatedCount: this.updatedCount
                }
            }));
        } catch (e) {
            this.errorMessage =
                (e && e.body && (e.body.message || (e.body.pageErrors && e.body.pageErrors[0] && e.body.pageErrors[0].message))) ||
                e?.message || 'Error al consultar precios.';
            this.dispatchEvent(new CustomEvent('pricesdone', {
                detail: { ok: false, statusCode: 'CLIENT', statusMessage: this.errorMessage }
            }));
        } finally {
            this.loading = false;
        }
    }

    get showDiag() { return DEBUG && !this.loading && (this.errorMessage || this.statusCode || this.rawResult); }
}