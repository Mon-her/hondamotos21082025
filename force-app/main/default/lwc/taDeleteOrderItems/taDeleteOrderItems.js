import { LightningElement, api, wire, track } from 'lwc';
import { getRecord, getFieldValue, getRecordNotifyChange } from 'lightning/uiRecordApi';
import { getRelatedListRecords } from 'lightning/uiRelatedListApi';
import { deleteRecord } from 'lightning/uiRecordApi';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';
import { CloseActionScreenEvent } from 'lightning/actions';

import STATUS_FIELD from '@salesforce/schema/Order.Status';
import NUMBER_FIELD from '@salesforce/schema/Order.OrderNumber';
import ESDUPLICADO_FIELD from '@salesforce/schema/Order.ta_EsDuplicado__c';

const ORDER_FIELDS = [STATUS_FIELD, NUMBER_FIELD, ESDUPLICADO_FIELD];

export default class TaDeleteOrderItems extends LightningElement {
    @api recordId; // order ID
    @track isLoading = false;

    @wire(getRecord, { recordId: '$recordId', fields: ORDER_FIELDS })
    order;

    // ✅ Get Order Items using related list API
    @wire(getRelatedListRecords, {
        parentRecordId: '$recordId',
        relatedListId: 'OrderItems',
        fields: [
            'OrderItem.Id',
            'OrderItem.Product2.Name',
            'OrderItem.Product2.ProductCode',
            'OrderItem.Quantity',
            'OrderItem.UnitPrice',
            'OrderItem.TotalPrice',
            'OrderItem.inventarioDisponible__c'
        ]
    })
    wiredOrderItems({ error, data }) {
        this.isLoading = true;
        
        if (data) {
            console.log('Order items data:', JSON.stringify(data, null, 2));
            this.orderItems = data.records.map(item => ({
                Id: item.id,
                Product2Name: item.fields.Product2?.value?.fields?.Name?.value || 'N/A',
                ProductCode: item.fields.Product2?.value?.fields?.ProductCode?.value || 'N/A',
                Quantity: item.fields.Quantity?.value || 0,
                UnitPrice: item.fields.UnitPrice?.value || 0,
                TotalPrice: item.fields.TotalPrice?.value || 0,
                inventarioDisponible__c: item.fields.inventarioDisponible__c?.value || false
            }));
            
            this.displayOrderItems = [...this.orderItems];
            this.selectedOrderItemsIds = [];
            this.isLoading = false;
            
        } else if (error) {
            console.error('Error loading order items:', error);
            this.showToast('Error', this.getErrorMessage(error), 'error');
            this.isLoading = false;
        }
    }

    get status() {
        return getFieldValue(this.order.data, STATUS_FIELD);
    }

    get number() {
        return getFieldValue(this.order.data, NUMBER_FIELD);
    }

    get esDuplicado() {
        return getFieldValue(this.order.data, ESDUPLICADO_FIELD);
    }

    get isBorrador() {
        return this.status === 'Borrador';
    }

    get canDeleteItems() {
        return this.isBorrador && this.esDuplicado;
    }

    @track orderItems = [];
    @track selectedOrderItemsIds = [];
    @track displayOrderItems = [];

    orderItemColumns = [
        {
            label: 'Producto',
            initialWidth: 260,
            fieldName: 'Product2Name',
            type: 'text',
            sortable: true
        },
        {
            label: 'Referencia',
            initialWidth: 100,
            fieldName: 'ProductCode',
            type: 'text',
            sortable: true
        },
        {
            label: 'Qx',
            initialWidth: 100,
            fieldName: 'Quantity',
            type: 'number',
            sortable: true
        },
        {
            label: 'Precio Unitario',
            initialWidth: 130,
            fieldName: 'UnitPrice',
            type: 'currency',
            typeAttributes: { currencyCode: 'COP' },
            sortable: true
        },
        {
            label: 'Precio Total',
            initialWidth: 150,
            fieldName: 'TotalPrice',
            type: 'currency',
            typeAttributes: { currencyCode: 'COP' },
            sortable: true
        },
        {
            label: 'Disponible',
            initialWidth: 120,
            fieldName: 'inventarioDisponible__c',
            type: 'boolean',
            sortable: true
        }
    ];

    handleRowSelection(event) {
        const selectedRows = event.detail.selectedRows;
        this.selectedOrderItemsIds = selectedRows.map(row => row.Id);
        console.log('Selected items:', this.selectedOrderItemsIds);
    }

    async handleDeleteItems() {
        if (this.selectedOrderItemsIds.length === 0) {
            this.showToast('Información', 'Seleccione al menos un ítem para eliminar', 'info');
            return;
        }

        this.isLoading = true;
        
        try {
            // Use Promise.all to delete all records simultaneously
            const deletePromises = this.selectedOrderItemsIds.map(orderItemId => 
                deleteRecord(orderItemId)
            );

            // Wait for all deletions to complete
            await Promise.all(deletePromises);
            
            this.showToast('Éxito', 'Ítems eliminados correctamente', 'success');
            
            // ✅ Force refresh of both the order and related lists
            getRecordNotifyChange([{ recordId: this.recordId }]);
            
            // ✅ Manually remove deleted items from local arrays for immediate UI update
            this.removeDeletedItemsFromLocalArrays();
            
            this.selectedOrderItemsIds = [];
            
            // Close the screen after a brief delay
            setTimeout(() => {
                this.dispatchEvent(new CloseActionScreenEvent());
            }, 1500);
            
        } catch (error) {
            console.error('Delete error:', error);
            this.showToast('Error', this.getErrorMessage(error), 'error');
        } finally {
            this.isLoading = false;
        }
    }

    // ✅ Remove deleted items from local arrays
    removeDeletedItemsFromLocalArrays() {
        const deletedIdsSet = new Set(this.selectedOrderItemsIds);
        
        this.orderItems = this.orderItems.filter(item => !deletedIdsSet.has(item.Id));
        this.displayOrderItems = this.displayOrderItems.filter(item => !deletedIdsSet.has(item.Id));
        
        console.log('Removed deleted items from local arrays');
    }

    get disableDeleteButton() {
        return this.selectedOrderItemsIds.length === 0 || this.isLoading;
    }

    get selectedItemsCount() {
        return this.selectedOrderItemsIds.length;
    }

    getErrorMessage(error) {
        let message = 'Error al procesar la solicitud';
        
        if (error.body && error.body.message) {
            message = error.body.message;
        } else if (error.message) {
            message = error.message;
        }
        
        return message;
    }

    showToast(title, message, variant) {
        const toastEvent = new ShowToastEvent({
            title,
            message,
            variant,
            mode: 'dismissable'
        });
        this.dispatchEvent(toastEvent);
    }
}