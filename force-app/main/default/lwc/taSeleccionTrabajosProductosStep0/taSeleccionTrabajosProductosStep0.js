import { LightningElement, api, track } from 'lwc';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';
import getWorkOrderByNumber from '@salesforce/apex/TA_SeleccionTrabajosProductos.getWorkOrderByNumber';

export default class TaSeleccionTrabajosProductosStep0 extends LightningElement {
    @api workOrderNumber;
    @track isSearching = false;

    get disabledSearch() {
        const n = Number(this.workOrderNumber);
        return !(Number.isFinite(n) && n > 0) || this.isSearching;
    }

    onChange(e){ this.workOrderNumber = e.detail.value; }

    onKeyDown(e){ if(e.key === 'Enter'){ this.onSearch(); } }

    async onSearch(){
        if (this.disabledSearch) return;
        this.isSearching = true;
        try {
            const wo = await getWorkOrderByNumber({ workOrderNumber: String(this.workOrderNumber) });
            if (wo && wo.Id) {
                this.dispatchEvent(new CustomEvent('found', { detail: { recordId: wo.Id, workOrder: wo } }));
            } else {
                this.toast('Aviso', 'No se encontró la Orden de Trabajo indicada.', 'warning');
            }
        } catch (e) {
            this.toast('Error', this.errorMessage(e), 'error');
        } finally {
            this.isSearching = false;
        }
    }

    toast(title, message, variant){ this.dispatchEvent(new ShowToastEvent({ title, message, variant })); }
    errorMessage(error){
        try {
            if(error?.body?.message) return error.body.message;
            if(typeof error === 'string') return error;
            return JSON.stringify(error, Object.getOwnPropertyNames(error));
        } catch { return 'Unknown error'; }
    }
}