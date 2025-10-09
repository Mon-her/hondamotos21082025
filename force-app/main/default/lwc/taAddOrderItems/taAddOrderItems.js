import { LightningElement, api, wire, track } from 'lwc';
import { getRecord, getFieldValue, notifyRecordUpdateAvailable } from 'lightning/uiRecordApi';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';
import { CloseActionScreenEvent } from 'lightning/actions';
import getProducts from '@salesforce/apex/TA_AddOrderItemsController.getProducts';
import addProducts from '@salesforce/apex/TA_AddOrderItemsController.addProducts';

import STATUS_FIELD from '@salesforce/schema/Order.Status';
import NUMBER_FIELD from '@salesforce/schema/Order.OrderNumber';
import WONUMBER_FIELD from '@salesforce/schema/Order.ordenTrabajo__r.WorkOrderNumber';
import WOSTATUS_FIELD from '@salesforce/schema/Order.ordenTrabajo__r.Status';
import ESDUPLICADO_FIELD from '@salesforce/schema/Order.ta_EsDuplicado__c';
const fields = [STATUS_FIELD, NUMBER_FIELD, WONUMBER_FIELD, WOSTATUS_FIELD, ESDUPLICADO_FIELD];
export default class TaAddOrderItems extends LightningElement {
    @api recordId; // order ID
    @track isLoading = true;

    @wire(getRecord, { recordId: '$recordId', fields })
    order;

    get status() {
        return getFieldValue(this.order.data, STATUS_FIELD);
    }

    get number() {
        return getFieldValue(this.order.data, NUMBER_FIELD);
    }

    get woNumber() {
        return getFieldValue(this.order.data, WONUMBER_FIELD);
    }

    get woStatus() {
        return getFieldValue(this.order.data, WOSTATUS_FIELD);
    }
    
    get isBorrador() {
        return this.status === 'Borrador';
    }

    get esDuplicado() {
        return getFieldValue(this.order.data, ESDUPLICADO_FIELD);
    }

    get showAddProducts() {
        return this.isBorrador && this.esDuplicado;
    }

    @track products = [];
    @track selectedProducts = [];
    @track selectedProductRows = [];
    @track showOnlySelectedProducts = false;
    @track totalQuantity = 0;
    @track searchTerm = '';
    @track draftProductsValues = [];
    @track displayProducts = [];

    productColumns = [
        {
            label: 'Producto',
            initialWidth : 250,
            fieldName: 'Name',
            type: 'text',
            sortable: true
        },
        {
            label: 'Referencia',
            initialWidth : 100,
            fieldName: 'ProductCode',
            type: 'text',
            sortable: true
        },
        /*{
            label: 'Descripción',
            initialWidth : 500,
            fieldName: 'Description',
            type: 'text',
            sortable: true
        },*/
        {
            label: 'Cantidad',
            initialWidth : 120,
            type: 'number', 
            fieldName: 'quantity',
            editable: true, // Keep this as true
            typeAttributes: {
                minimum: 1,
                maximum: 100,
                step: 1
            },
            cellAttributes: {
                alignment: 'left',
                // Add this to enable custom editing
                class: 'slds-cell-edit slds-grid slds-grid_align-spread' 
            }
        }
    ];

   
    @wire(getProducts)
    wiredProducts({ error, data }) {
        this.isLoading = true;
        
        if (data) {
            this.products = data.map(p => ({
                ...p,
                quantity: null,
                codigoProducto: p.ProductCode,
                quantityCellClass: 'slds-cell-edit'
            }));
            this.displayProducts = [...this.products];
            this.error = undefined;
            this.isLoading = false;
            console.log('todo ok dentro de wiredProducts');
        } else if (error) {
            this.error = error;
            this.showToast('Error', this.getErrorMessage(error), 'error');
            this.isLoading = false;
        }
    }

    handleSearch(event) {
        this.searchTerm = event.target.value.toLowerCase();
        console.log('this.searchTerm',this.searchTerm);
        this.applyFilters();
    }

    handleProductSelection(event) {
        this.selectedProductRows = event.detail.selectedRows;
    }

    handleQuantityChange(event) {
        const draftItems = event.detail.draftValues;
        console.log('entering handleQuantityChange');
        if (draftItems && draftItems.length > 0) {
            // Update the main products array
            this.products = this.products.map(item => {
                const draftItem = draftItems.find(draft => draft.Id === item.Id);
                if (draftItem) {
                    // Convert to number if it's a string
                    if (typeof draftItem.quantity === 'string') {
                        draftItem.quantity = Number(draftItem.quantity).toFixed(0);
                    }
                    
                    const updatedItem = { ...item, ...draftItem };
                    updatedItem.quantityCellClass = this.validarCantidad(updatedItem) 
                        ? 'slds-cell-edit' 
                        : 'slds-cell-edit slds-has-error';
                    return updatedItem;
                }
                return item;
            });
            
            // Force update of visible products
            this.applyFilters();
            
            // Clear draft values to prevent duplicate edits
            this.draftProductsValues = [];
        }
    }
    
    validarCantidad(item) {
        if (!item.quantity || Number(item.quantity) <= 0) {
            return false;
        }else return true;
    }
    
    toggleShowOnlySelected() {
        this.showOnlySelectedProducts = !this.showOnlySelectedProducts;
        //this.onlyWithQuantity = event.target.checked;
        this.applyFilters();
    }

    applyFilters() {
        console.log('entering applyFilters');
        this.isLoading = true;
        this.displayProducts = this.products.filter(product => {
            const matchesSearch = !this.searchTerm || 
                product.Name.toLowerCase().includes(this.searchTerm) ||
                product.ProductCode.toLowerCase().includes(this.searchTerm) ;//||
                //(product.Description && product.Description.toLowerCase().includes(this.searchTerm));
            
            const matchesQuantity = !this.showOnlySelectedProducts || 
                (product.quantity && product.quantity > 0);
            
            return matchesSearch && matchesQuantity; 
        });
        this.isLoading = false;
    }
    
    
    saveAdditionalProducts() {
        const productosSeleccionados = this.products.filter(item => 
            Number(item.quantity) > 0 && this.validarCantidad(item)
        );
        
        if (productosSeleccionados.length === 0) {
            this.showToast('Productos del pedido', 'No se seleccionó ningún producto!', 'info');
            return;
        }
        
        const productsToSend = productosSeleccionados.map(p => {
            console.log(p,p);
            return {
                productId: p.Id,
                quantity: p.quantity,
                productCode: p.codigoProducto
            };
        });
        console.log('productsToSend',productsToSend);
        this.isLoading = true;
        addProducts({
            orderId: this.recordId,
            products: productsToSend
        })
        .then(result => {
            if (result.isSuccess) {
                this.showToast('Éxito', 'Productos agregados al pedido correctamente', 'success');
                //this.dispatchEvent(new CloseActionScreenEvent());
                setTimeout(() => {
                    this.dispatchEvent(new CloseActionScreenEvent());
                }, 3000);
            }
        })
        .catch(error => {
            this.showToast('Error', this.getErrorMessage(error), 'error');
        })
        .finally(() => {
            this.isLoading = false;
        });

        
    }
    
    get toggleButtonLabel() {
        return this.showOnlySelectedProducts ? 'Mostrar Todos' : 'Mostrar Solo Seleccionados';
    }

    get selectedProductsCount() {
        return this.products.filter(item => 
            item.quantity > 0 && this.validarCantidad(item)
        ).length;
    }

    get disableAddProductsButton() {
        return this.selectedProductsCount === 0;
    }

    get totalProductsQuantity() {
        return this.products.reduce((accumulator, currentValue) => accumulator + (currentValue.quantity ? Number(currentValue.quantity) : 0) , 0);
    }
    
    getErrorMessage(error) {
        let message = 'Error al cargar productos';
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