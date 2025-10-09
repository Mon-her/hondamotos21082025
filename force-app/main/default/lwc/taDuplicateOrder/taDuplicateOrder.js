import { LightningElement, api, wire } from 'lwc';
import { getRecord, getFieldValue } from 'lightning/uiRecordApi';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';
import { refreshApex } from '@salesforce/apex';
import { NavigationMixin } from 'lightning/navigation';
import duplicateOrder from '@salesforce/apex/TA_DuplicateOrder.duplicateOrder';

const ORDER_FIELDS = [
    'Order.OrderNumber',
    'Order.Status',
    'Order.Id'
];

export default class TaDuplicateOrder extends NavigationMixin(LightningElement) {
    @api recordId;
    
    isLoading = false;
    buttonLabel = 'Duplicar Pedido';
    newOrderId = null;
    orderDuplicated = false;

    @wire(getRecord, { recordId: '$recordId', fields: ORDER_FIELDS })
    order;

    get status() {
        return getFieldValue(this.order.data, ORDER_FIELDS[1]);
    }

    get isAnulado() {
        return this.status === '4';
    }

    get isButtonDisabled() {
        return this.isLoading || !this.isAnulado;
    }

    async handleDuplicateOrder() {
        this.isLoading = true;
        this.buttonLabel = 'Duplicando...';
        
        try {
            this.newOrderId = await duplicateOrder({ originalOrderId: this.recordId });
            
            this.mostrarToast('Éxito', 'Pedido duplicado correctamente', 'success');
            await refreshApex(this.order);
            this.orderDuplicated = true;
        } catch (error) {
            this.mostrarToast('Error', error.body.message, 'error');
        } finally {
            this.isLoading = false;
            this.buttonLabel = 'Duplicar Pedido';
        }
    }

    navigateToNewOrder() {
        this[NavigationMixin.Navigate]({
            type: 'standard__recordPage',
            attributes: {
                recordId: this.newOrderId,
                objectApiName: 'Order',
                actionName: 'view'
            }
        });
    }

    mostrarToast(titulo, mensaje, variante) {
        const toastEvent = new ShowToastEvent({
            title: titulo,
            message: mensaje,
            variant: variante,
            mode: 'dismissable'
        });
        this.dispatchEvent(toastEvent);
    }
}