import { LightningElement, api, wire } from 'lwc';
import { getRecord, getFieldValue } from 'lightning/uiRecordApi';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';
import { refreshApex } from '@salesforce/apex';
import crearPedido from '@salesforce/apex/TA_CrearPedidoUNOEE.crearPedido';
import { CloseActionScreenEvent } from 'lightning/actions';

// Campos del objeto Order que necesitamos
const ORDER_FIELDS = [
    'Order.OrderNumber',
    'Order.Status',
    'Order.ID_de_pedido_ERP__c'
];

export default class TaEnviarPedidoUNOEE extends LightningElement {
    @api recordId; // ID del Pedido
    
    isLoading = false;
    buttonLabel = 'Enviar a UNOEE';

    // Wire service para obtener los datos del pedido
    @wire(getRecord, { recordId: '$recordId', fields: ORDER_FIELDS })
    order;

    // Getter para obtener el valor del campo Status
    get status() {
        return getFieldValue(this.order.data, ORDER_FIELDS[1]); // ORDER_FIELDS[1] es 'Order.Status'
    }

    // Getter para verificar si el pedido está en estado Borrador
    get isDraft() {
        return this.status === 'Borrador';
    }

    // 🔥 GETTER CORREGIDO para el atributo disabled
    get isButtonDisabled() {
        return this.isLoading || !this.isDraft;
    }

    async handleSendOrder() {
        this.isLoading = true;
        this.buttonLabel = 'Enviando...';
        
        try {
            // Preparar entrada para el llamado Apex
            /*const input = {
                orderId: this.recordId,
                sendLater: false // Siempre enviar inmediatamente
            };*/

            // Llamar al método Apex
            console.log('this.recordId',this.recordId);
            const responses = await crearPedido({ orderId: this.recordId });//const responses = await crearPedido({ inputs: [input] });
            
            if (responses && responses.length > 0) {
                const response = responses[0];
                
                if (response.isSuccess) {
                    this.mostrarToast('Éxito', 'Pedido enviado correctamente al sistema UNOEE', 'success');
                    
                    // Actualizar los datos wire
                    await refreshApex(this.order);
                    
                    //this.dispatchEvent(new CloseActionScreenEvent());
                    setTimeout(() => {
                        this.dispatchEvent(new CloseActionScreenEvent());
                    }, 2000);
                    
                } else {
                    // Manejar error de la API
                    this.manejarErrorRespuesta(response);
                }
            } else {
                this.mostrarToast('Error', 'No se recibió respuesta del servidor', 'error');
            }
            
        } catch (error) {
            // Manejar errores inesperados
            this.manejarErrorInesperado(error);
        } finally {
            this.isLoading = false;
            this.buttonLabel = 'Enviar a UNOEE';
        }
    }

    manejarErrorRespuesta(response) {
        let mensajeError = 'Error desconocido en el sistema UNOEE';
        
        try {
            const responseBody = JSON.parse(response.responseBody);
            mensajeError = responseBody.error || responseBody.message || response.responseBody;
        } catch (e) {
            mensajeError = response.responseBody || `Error: ${response.statusCode}`;
        }
        
        this.mostrarToast('Error en UNOEE', mensajeError, 'error');
    }

    manejarErrorInesperado(error) {
        console.error('Error inesperado:', error);
        
        let mensajeError = 'Error inesperado al procesar la solicitud';
        
        if (error.body && error.body.message) {
            mensajeError = error.body.message;
        } else if (error.message) {
            mensajeError = error.message;
        }
        
        this.mostrarToast('Error del Sistema', mensajeError, 'error');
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

    // Agregar estos getters en tu archivo .js
    get orderNumber() {
        return getFieldValue(this.order.data, ORDER_FIELDS[0]); // Order.OrderNumber
    }

    get status() {
        return getFieldValue(this.order.data, ORDER_FIELDS[1]); // Order.Status
    }

    get erpId() {
        return getFieldValue(this.order.data, ORDER_FIELDS[2]); // Order.ID_de_pedido_ERP__c
    }
}