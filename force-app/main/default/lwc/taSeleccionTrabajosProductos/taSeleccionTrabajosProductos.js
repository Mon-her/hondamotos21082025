import { LightningElement, api, wire, track } from 'lwc';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';
import getInitialData from '@salesforce/apex/TA_SeleccionTrabajosProductos.getInitialData';
import getWorkTypes from '@salesforce/apex/TA_SeleccionTrabajosProductos.getWorkTypes';
import sendMainWorkType from '@salesforce/apex/TA_SeleccionTrabajosProductos.sendMainWorkType';
import getSecondaryWorkTypes from '@salesforce/apex/TA_SeleccionTrabajosProductos.getSecondaryWorkTypes';
import sendTrabajosSecundarios from '@salesforce/apex/TA_SeleccionTrabajosProductos.sendTrabajosSecundarios';
import getProducts from '@salesforce/apex/TA_SeleccionTrabajosProductos.getProducts';
import sendProductosAdicionales from '@salesforce/apex/TA_SeleccionTrabajosProductos.sendProductosAdicionales';
import getCampaignVehicles from '@salesforce/apex/TA_SeleccionTrabajosProductos.getCampaignVehicles';
import getSecondaryWorkTypesCampaigns from '@salesforce/apex/TA_SeleccionTrabajosProductos.getSecondaryWorkTypesCampaigns';
import sendTrabajosSecundariosCampanas from '@salesforce/apex/TA_SeleccionTrabajosProductos.sendTrabajosSecundarios';
import createTaskRejectingCampaigns from '@salesforce/apex/TA_SeleccionTrabajosProductos.createTaskRejectingCampaigns';
import getWorkOrderSummaryData from '@salesforce/apex/TA_SeleccionTrabajosProductos.getWorkOrderSummaryData';
import updateWorkOrderStatus from '@salesforce/apex/TA_SeleccionTrabajosProductos.updateWorkOrderStatus';
import getWorkOrderByNumber from '@salesforce/apex/TA_SeleccionTrabajosProductos.getWorkOrderByNumber';
import { getObjectInfo, getPicklistValuesByRecordType } from 'lightning/uiObjectInfoApi';
import WORK_ORDER_OBJECT from '@salesforce/schema/WorkOrder';
import CATEGORIA_SERVICIO_FIELD from '@salesforce/schema/WorkOrder.categoriaServicio__c';
import { NavigationMixin } from 'lightning/navigation';
import { FlowNavigationNextEvent } from 'lightning/flowSupport';
import { refreshApex } from '@salesforce/apex';
import { getRecord, getFieldValue, notifyRecordUpdateAvailable } from 'lightning/uiRecordApi';

import STATUS_FIELD from '@salesforce/schema/WorkOrder.Status';
import NUMBER_FIELD from '@salesforce/schema/WorkOrder.WorkOrderNumber';
import CATEGORIA_FIELD from '@salesforce/schema/WorkOrder.categoriaServicio__c';
import REQUIERECOTIZACIONREPUESTOS_FIELD from '@salesforce/schema/WorkOrder.requiereCotizacionRepuestos__c';
const fields = [STATUS_FIELD, NUMBER_FIELD, CATEGORIA_FIELD, REQUIERECOTIZACIONREPUESTOS_FIELD];
/* Add WorkOrder fields you need to query
const WORKORDER_FIELDS = [
    'WorkOrder.WorkOrderNumber',
    'WorkOrder.Id',
    'WorkOrder.AssetId'
    // Add all other fields you need from the original implementation
];*/

export default class bodegaTASeleccionTrabajosProductos extends NavigationMixin(LightningElement) {
     objectInfo;
    currentPageReference;
    @api recordId; // Service Appointment ID
     @api workOrderNumber; // Can be passed when action is invoked
    @api calledFromFlujoPrioritario; // Can be passed when action is invoked

    // Data from server
    @track initialData;
    @track workOrder = {};
    @track asset = {};
    @track location = {Name:''};
    @track taller = {Name:''};
    @track mainWorkType = {Name:''};
    @track hasCampaign = false;

    // Display mode states
    @track showMainComponent = false;
    @track showLookupComponent = true;
    
    // Step 1: Main Work Type
    @track categoriaServicioOptions = [];
    @track selectedCategoriaServicio;
    @track workTypes = [];
    @track selectedWorkTypeId;
    @track selectedWorkTypes = []; //Testing

    @track showInventoryModal = false;
    @track insufficientInventory = [];
    @track otherWarehouseInventory = [];

    // Step 2: Secondary Work Types
    @track selectedSecondaryCategories = [];
    @track secondaryWorkTypes = [];
    @track selectedSecondaryWorkTypes = [];
    @track totalDuration = 0;

    // Step 3: Additional Products
    @track products = [];
    @track selectedProducts = [];
    @track selectedProductRows = [];
    @track showOnlySelectedProducts = false;
    @track totalQuantity = 0;
    @track searchTerm = '';
    //@track filteredProducts = [];
    @track draftProductsValues = [];
    @track displayProducts = [];
    
    // Step 4: Campaign Work Types
    @track categoriaServicioCampanaOptions = [];
    @track campaignVehicles = [];
    @track selectedCampaignVehicles = [];
    @track selectedCampaignCategories = [];
    @track campaignWorkTypes = [];
    @track selectedCampaignWorkTypes = [];
    @track campaignTotalDuration = 0;
    
    //Summary data
    @track summaryData = {
        productRequired: [],
        workTypesWithProducts: [],
        workTypesWithoutProducts: [],
        isSuccess: true,
        status: '',
        workOrder: {},
        mainWorkType: {}
    };

    //Finishing step
    @track isCompleted = false;
    @track seeGoWOButton = false;
    @api finishedFlujoPrioritario = false;


    // Current step
    @track currentStep = 1;
    @track isLoading = false;
    @track seeNavigationButtons = true;
    
    // Track if we've already loaded data to prevent multiple loads
    hasLoadedData = false;


    /*connectedCallback() {
        if (this.workOrderNumber) {
            this.loadWorkOrder();
        } else {
            this.showLookupComponent = true;
        }
    }*/

    loadWorkOrder() {
        this.isLoading = true;
        getWorkOrderByNumber({ workOrderNumber: this.workOrderNumber })
            .then(result => {
                const errorMessage = this.getErrorMessage(result);
                //this.showToast('result', errorMessage, 'error');
                if (result) {
                    this.workOrder = result;
                    //this.showLookupComponent = false;
                    //this.showMainComponent = true;
                    this.recordId = this.workOrder.Id;
                    //this.showToast(' this.recordId',  this.recordId, 'success');
                    // Load your asset and other data here as in original implementation
                    //this.asset = data.asset;
                    //this.hasCampaign = data.hasCampaign;

                } else {
                    this.showToast('Error', 'No se encontró la orden de trabajo', 'error');
                }
                this.isLoading = false;
                // [MODO REPUESTOS] Enforce routing to Paso 2 al finalizar init
                if (this.isRepuestosMode) {
                    this.currentStep = 2;
                    this.seeNavigationButtons = true;
                    this.seeGoWOButton = false;
                    this.isCompleted = false;
                }

            })
            .catch(error => {
                console.log(error);
                const errorMessage = this.getErrorMessage(error);
                this.showToast('Error', errorMessage, 'error');
                //this.showToast('Error', error.body.message, 'error');
                this.isLoading = false;
            });
    }

    handleWorkOrderSelection(event) {
        this.workOrderNumber = event.detail.value;
        const num = Number(this.workOrderNumber);
        if (Number.isFinite(num) && num > 0) {
            this.loadWorkOrder();
        }
    }

    showToast(title, message, variant) {
        this.dispatchEvent(new ShowToastEvent({ title, message, variant }));
    }

    workTypeColumns = [
        {
            label: 'Nombre',
            fieldName: 'Name',
            type: 'text',
            sortable: true,
            cellAttributes: {
                class: 'slds-text-title_bold'
            }
        },
        {
            label: 'Duración estimada (mins)',
            fieldName: 'EstimatedDuration',
            type: 'number',
            sortable: true,
            cellAttributes: {
                alignment: 'left'
            },
            typeAttributes: {
                minimumFractionDigits: 0,
                maximumFractionDigits: 0
            }
        },
        {
            label: 'No. Operación',
            fieldName: 'NoOperacion__c',
            type: 'text',
            sortable: true
        },
        {
            label: 'Descripción',
            fieldName: 'Description',
            type: 'text',
            sortable: true,
            cellAttributes: {
                class: 'slds-text-title_caps'
            }
        }
    ];

    productColumns = [
        {
            label: 'Producto',
            fieldName: 'Name',
            type: 'text',
            sortable: true
        },
        {
            label: 'Referencia',
            fieldName: 'ProductCode',
            type: 'text',
            sortable: true
        },
        /*{
            label: 'Descripción',
            fieldName: 'Description',
            type: 'text',
            sortable: true
        },*/
        {
            label: 'Cantidad',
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

    campaignVehicleColumns = [
        {
            label: 'Campaña',
            fieldName: 'nombreCampana__c',
            type: 'text',
            sortable: true,
            cellAttributes: {
                class: 'slds-text-title_bold'
            }
        },
        {
            label: 'Estado',
            fieldName: 'Estado__c',
            type: 'text',
            sortable: true/*,
            cellAttributes: {
                class: 'slds-text-title_bold'
            }*/
        }
    ];

    

    
    @wire(getRecord, { recordId: '$recordId', fields })
    ot;

    get status() {
        return getFieldValue(this.ot.data, STATUS_FIELD);
    }

    get number() {
        return getFieldValue(this.ot.data, NUMBER_FIELD);
    }
    get categoria() {
        if (this.ot) return getFieldValue(this.ot.data, CATEGORIA_FIELD);
        else return '';
    }

    get requiereCotizacionRepuestos() {
        if (this.ot) return getFieldValue(this.ot.data, REQUIERECOTIZACIONREPUESTOS_FIELD);
        else return '';
    }

    @wire(getInitialData, { workOrderId: '$recordId' })
    wiredInitialData({ error, data }) {
        console.log('wiredInitialData');
        console.log('data',data);
        console.log('this.hasLoadedData',this.hasLoadedData);
        //try {
            if (data && !this.hasLoadedData) {
                //console.log('data', data);
                //let datos = this.getErrorMessage(data);
//                this.showToast('data wireInitialData', datos, 'success');

                this.hasLoadedData = true;
                this.initialData = data;
                this.workOrder = data.workOrder;
                // [MODO REPUESTOS] Activación basada en picklist 'Si' en WorkOrder.requiereCotizacionRepuestos__c
                const _repVal = (this.workOrder && this.workOrder.requiereCotizacionRepuestos__c) || null;
                this.isRepuestosMode = (_repVal === 'Si');
                // [MODO REPUESTOS] Debug
                try { console.debug('Repuestos picklist', _repVal, 'isRepuestosMode=', this.isRepuestosMode); } catch(e) {}
                // [MODO REPUESTOS] Si está activo, no mostramos Paso 1 ni Paso 4 y empezamos en Paso 2
                if (this.isRepuestosMode) {
                    this.hasCampaign = false; // evitar campañas en corte de repuestos
                    this.currentStep = 2;     // saltar Paso 1
                }

                this.asset = data.asset;
                this.location = data.bodega;
                this.taller = data.taller;
                this.mainWorkType = data.tipoTrabajoPrincipal;
                
                
                this.hasCampaign = data.hasCampaign;
                console.log('asset', this.asset);
                console.log('workOrder', this.workOrder);
                this.showLookupComponent = false;
                this.showMainComponent = true;
 
                // Initialize other properties...
                /*if (!this.isRepuestosMode && stat != 'Nuevo' && this.workOrder.Status != 'En elaboración'){
                    this.loadSummaryData();
                    this.isCompleted = true;
                    this.currentStep = 5;

                    if (this.workOrder.Status != 'Aprobado temporal') this.seeGoWOButton = true;
                    if (this.workOrder.Status == 'Aprobado temporal' && this.calledFromFlujoPrioritario) this.seeGoWOButton = true;
                    this.seeNavigationButtons = false;
                }else{
                    // Set default values for Step 1
                    if (this.workOrder.categoriaServicio__c) {
                        this.selectedCategoriaServicio = this.workOrder.categoriaServicio__c;
                        this.loadWorkTypes();
                    }
                   
                }*/
               if (!this.isRepuestosMode && this.workOrder.Status != 'Nuevo' && this.workOrder.Status != 'En elaboración'){
                    this.loadSummaryData();
                    this.isCompleted = true;
                    this.currentStep = 5;

                    if (this.workOrder.Status != 'Aprobado temporal') this.seeGoWOButton = true;
                    if (this.workOrder.Status == 'Aprobado temporal' && this.calledFromFlujoPrioritario) this.seeGoWOButton = true;
                    this.seeNavigationButtons = false;
                }else{
                    // Set default values for Step 1
                    if (this.workOrder.categoriaServicio__c) {
                        this.selectedCategoriaServicio = this.workOrder.categoriaServicio__c;
                        this.loadWorkTypes();
                    }
                   
                }
               
                
                this.isLoading = false;
            } else if (error) {
                console.error('Error loading initial data:', error);
                 const errorMessage = this.getErrorMessage(error);
                this.showToast('Error', errorMessage, 'error');
            }
        //} catch (error) {
        //    const errorMsg = this.getErrorMessage(data);
        //     this.showToast('Error', errorMsg, 'error');
        //}
        
    }




    // Step 1: Main Work Type
    // First get the default record type ID
    @wire(getObjectInfo, { objectApiName: WORK_ORDER_OBJECT })
    objectInfoWire({ error, data }) {
        if (data) {
            this.objectInfo = data;
            this.error = undefined;
        } else if (error) {
            this.error = error;
            this.isLoading = false;
        }
    }

    /* Then get picklist values for the field
    @wire(getPicklistValuesByRecordType, {
        objectApiName: WORK_ORDER_OBJECT,
        recordTypeId: '$objectInfo.defaultRecordTypeId'
    })
    picklistValuesWire({ error, data }) {
        this.isLoading = true;
        if (data) {
            this.categoriaServicioOptions = data.picklistFieldValues[
                CATEGORIA_SERVICIO_FIELD.fieldApiName
            ].values.map(item => ({
                label: item.label,
                value: item.value
            }));
            this.isLoading = false;
        } else if (error) {
            console.error('Error loading picklist values', error);
            this.isLoading = false;
        }
    }*/

    // Then get picklist values for the field
    @wire(getPicklistValuesByRecordType, {
        objectApiName: WORK_ORDER_OBJECT,
        recordTypeId: '$objectInfo.defaultRecordTypeId'
    })
    picklistValuesWire({ error, data }) {
        this.isLoading = true;
        if (data) {
            // Get all values first
            const allValues = data.picklistFieldValues[
                CATEGORIA_SERVICIO_FIELD.fieldApiName
            ].values;
            
            // Filter to only include items containing "Campaña" (case insensitive)
            this.categoriaServicioCampanaOptions = allValues
                .filter(item => 
                    item.label.toLowerCase().includes('campaña') || 
                    item.value.toLowerCase().includes('campaña')
                )
                .map(item => ({
                    label: item.label,
                    value: item.value
                }));
            // Filter to only include items containing "Campaña" (case insensitive)
            this.categoriaServicioOptions = allValues
                .filter(item => 
                    !item.label.toLowerCase().includes('campaña') && 
                    !item.value.toLowerCase().includes('campaña')
                )
                .map(item => ({
                    label: item.label,
                    value: item.value
                }));
            
            this.isLoading = false;
        } else if (error) {
            console.error('Error loading picklist values', error);
            this.isLoading = false;
        }
    }

    handleCategoriaServicioChange(event) {
        try {
            // Reset selection when category changes
            this.selectedWorkTypes = [];
            this.selectedWorkTypeId = null;

            this.selectedCategoriaServicio = event.detail.value;
            this.loadWorkTypes();
        } catch (error) {
            console.log('error',error);
        }
        
    }
    
    loadWorkTypes() {
        if (this.selectedCategoriaServicio && this.asset?.Modelo__c) {
            this.isLoading = true;
            getWorkTypes({
                categoriaServicio: this.selectedCategoriaServicio,
                assetModel: this.asset.Modelo__c
            })
            .then(result => {
                this.workTypes = result;
                this.isLoading = false;
                
                // Set default work type if exists
                if (this.workOrder.WorkTypeId) {
                    this.selectedWorkTypeId = this.workOrder.WorkTypeId;
                    //pass from selectedWworkTypeId to an array of Id of worktype s
                    this.selectedWorkTypes = [this.workOrder.WorkTypeId];
                    
                }
            })
            .catch(error => {
                this.showToast('Error', error.body.message, 'error');
                this.isLoading = false;
            });
        }
    }

    
    handleWorkTypeSelection(event) {
        //this.selectedWorkTypeId = event.detail.value;
        this.selectedWorkTypeId = event.detail.selectedRows[0].Id;        
        this.selectedWorkTypes = [this.workOrder.WorkTypeId];
    }
    
    
    async saveMainWorkType() {
        if (!this.selectedWorkTypeId) {
            this.showToast('Error', 'Por favor seleccione un tipo de trabajo', 'error');
            return;
        }
        
        this.isLoading = true;
        
        try {
            const result = await sendMainWorkType({
                workOrderId: this.workOrder.Id,
                categoriaServicio: this.selectedCategoriaServicio,
                workTypeId: this.selectedWorkTypeId
            });

            if (result.isSuccess) {
                this.showToast('Éxito', 'Tipo de trabajo principal guardado correctamente', 'success');
                this.currentStep = 2;
                notifyRecordUpdateAvailable([{ recordId: this.recordId }]);
                refreshApex(this.ot);
                
            } else if (result.status === 'INSUFFICIENT_INVENTORY') {
                // Show inventory modal instead of proceeding
                this.insufficientInventory = result.insufficientInventory;
                this.otherWarehouseInventory = result.inventoryOtherWarehouses;
                this.showInventoryModal = true;
                console.log('Inventory Data:', JSON.parse(JSON.stringify(this.insufficientInventory)));
            }
        } catch (error) {
            this.showToast('Error', error.body.message, 'error');
        } finally {
            this.isLoading = false;
        }
    }


    get insufficientInventoryColumns() {
        return [
            { label: 'Referencia', fieldName: 'referencia', type: 'text' },
            { label: 'Producto', fieldName: 'productName', type: 'text' },
            { label: 'Qx requerida', fieldName: 'cantidadRequerida', type: 'number' },
            { label: 'Qx disponible', fieldName: 'cantidadDisponible', type: 'number' }
        ];
    }

    get otherWarehouseColumns() {
        return [
            { label: 'Referencia', fieldName: 'referencia', type: 'text' },
            { label: 'Producto', fieldName: 'productName', type: 'text' },
            { label: 'Qx requerida', fieldName: 'cantidadRequerida', type: 'number' },
            { label: 'Qx disponible', fieldName: 'cantidadDisponible', type: 'number' },
            { label: 'Cód. Bodega', fieldName: 'codigoBodega', type: 'text' }
        ];
    }

    closeInventoryModal() {
        this.showInventoryModal = false;
        // Optional: reset the selection if inventory is insufficient
        // this.selectedWorkTypeId = null;
    }

    // Step 2: Secondary Work Types
    handleSecondaryCategoriesChange(event) {
        this.selectedSecondaryCategories = event.detail.value;
        this.loadSecondaryWorkTypes();
    }
    
    loadSecondaryWorkTypes() {
        if (this.selectedSecondaryCategories.length > 0 && this.asset?.Modelo__c) {
            this.isLoading = true;
            getSecondaryWorkTypes({
                categorias: this.selectedSecondaryCategories,
                assetModel: this.asset.Modelo__c,
                workOrderId: this.workOrder.Id
            })
            .then(result => {
                this.secondaryWorkTypes = result;
                this.isLoading = false;
            })
            .catch(error => {
                this.showToast('Error', error.body.message, 'error');
                this.isLoading = false;
            });
        } else {
            this.secondaryWorkTypes = [];
        }
    }
    
    handleSecondaryWorkTypeSelection(event) {
        //this.selectedSecondaryWorkTypes = event.detail.selectedRows;
        const selectedRows = event.detail.selectedRows;
        this.selectedSecondaryWorkTypes = selectedRows.map(row => row.Id);
        console.log('selectedRows', selectedRows);
        console.log('this.selectedSecondaryWorkTypes', this.selectedSecondaryWorkTypes);
        this.calculateTotalDuration();
    }
    
    calculateTotalDuration() {
        this.totalDuration = this.selectedSecondaryWorkTypes.reduce((total, wtId) => {
            const wt = this.secondaryWorkTypes.find(w => w.Id === wtId);
            return total + (wt?.EstimatedDuration || 0);
        }, 0);
    }
    
    saveSecondaryWorkTypes() {
        if (this.selectedSecondaryWorkTypes.length === 0 && !this.isRepuestosMode) {
            this.isLoading = false;
            this.showToast('Selección de trabajos adicionales', 'Ningún trabajo adicional seleccionado!', 'info');
            
            if (this.hasCampaign) this.loadSummaryData();

            this.currentStep = this.hasCampaign ? 5 : 3; 
            return;
        }
        if (this.selectedSecondaryWorkTypes.length === 0 && this.isRepuestosMode) {
            this.isLoading = false;
            this.showToast('Selección de trabajos adicionales', 'Debe seleccionar al menos un trabajo adicional!', 'warning');
            return;
        }

        this.isLoading = true;
        sendTrabajosSecundarios({
            workOrderId: this.workOrder.Id,
            workTypeIds: this.selectedSecondaryWorkTypes
        ,
            // [MODO REPUESTOS] Parametro para delta
            modoRepuestos: this.isRepuestosMode
        })
        .then(result => {
            //this.showToast('Éxito', 'Tipos de trabajo secundarios guardados correctamente', 'success');
            
            // Skip to step 4 if has campaign, otherwise go to step 3
            //this.currentStep = this.hasCampaign ? 4 : 3;
            //this.isLoading = false;
            console.log('Secondary work types result:', JSON.stringify(result));

            if (result.isSuccess) {
                this.showToast('Éxito', 'Tipos de trabajo secundarios guardados correctamente', 'success');
                // Skip to step 4 if has campaign, otherwise go to step 3
                //this.currentStep = this.hasCampaign ? 5 : 3;
                this.currentStep = (this.hasCampaign || this.isRepuestosMode) ? 5 : 3;
                if (this.currentStep==5) this.loadSummaryData();
            } else if (result.status === 'INSUFFICIENT_INVENTORY') {
                // Show inventory modal instead of proceeding
                this.insufficientInventory = result.insufficientInventory;
                this.otherWarehouseInventory = result.inventoryOtherWarehouses;
                this.showInventoryModal = true;
                console.log('Modal visibility:', this.showInventoryModal);
                console.log('Inventory Data:', JSON.parse(JSON.stringify(this.insufficientInventory)));
            }
        })
        .catch(error => {
            this.showToast('Error', error.body.message, 'error');
            this.isLoading = false;
        })
        .finally(() => {
            this.isLoading = false;
        });
    }
    
    // Step 3: Additional Products
    loadProducts() {
        this.isLoading = true;
        getProducts({
                workOrderId: this.workOrder.Id
            })
            .then(result => {
                this.products = result.map(p => ({
                    ...p,
                    quantity: null,
                    codigoProducto : p.ProductCode,
                    quantityCellClass: 'slds-cell-edit'
                    //isSelected: false
                }));
                //this.filterProducts(); // Initialize filtered list
                //this.updateSelectedProducts(); // Initialize selected products
                this.displayProducts = [...this.products];
                this.isLoading = false;
            })
            .catch(error => {
                this.showToast('Error', this.getErrorMessage(error), 'error');
                this.isLoading = false;
            });
    }

    handleSearch(event) {
        this.searchTerm = event.target.value.toLowerCase();
        console.log('this.searchTerm',this.searchTerm);
        //this.filterProducts();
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
            this.showToast('Productos adicionales', 'No se seleccionó ningún producto adicional!', 'info');
            // [MODO REPUESTOS] Si es repuestos o no hay campañas, ir al Resumen directamente
            if (this.isRepuestosMode || !this.hasCampaign) {
                this.loadSummaryData();
                this.currentStep = 5;
            } else {
                this.currentStep = 4;
                this.loadCampaignVehicles();
            }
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
        sendProductosAdicionales({
            workOrderId: this.workOrder.Id,
            products: productsToSend
        ,
            // [MODO REPUESTOS] Parametro para delta
            modoRepuestos: this.isRepuestosMode
        })
        .then(result => {
           if (result.isSuccess) {
                this.showToast('Éxito', 'Productos adicionales guardados correctamente', 'success');
                this.currentStep = 4;
                this.loadCampaignVehicles();
            } else if (result.status === 'INSUFFICIENT_INVENTORY') {
                // Show inventory modal instead of proceeding
                this.insufficientInventory = result.insufficientInventory;
                this.otherWarehouseInventory = result.inventoryOtherWarehouses;
                this.showInventoryModal = true;
                console.log('Inventory Data:', JSON.parse(JSON.stringify(this.insufficientInventory)));
            }
        })
        .catch(error => {
            this.showToast('Error', error.body.message, 'error');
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

    get totalProductsQuantity() {
        //return this.products.reduce((total, product) => total + (product.quantity || 0), 0);
        return this.products.reduce((accumulator, currentValue) => accumulator + (currentValue.quantity ? Number(currentValue.quantity) : 0) , 0);
    }

    // Step 4: Campaign Work Types
    loadCampaignVehicles() {
        console.log('loadCampaignVehicles');
        this.isLoading = true;
        getCampaignVehicles({ workOrderId: this.workOrder.Id })
            .then(result => {
                this.campaignVehicles = result;
                this.isLoading = false;

                if (this.campaignVehicles.length==0){
                    this.showToast('Campañas', 'No hay campañas relacionadas al vehículo!', 'info');
                }
            })
            .catch(error => {
                this.showToast('Error', error.body.message, 'error');
                this.isLoading = false;
            });
    }
    
    handleCampaignVehicleSelection(event) {
        //this.selectedCampaignVehicles = event.detail.selectedRows;
        const selectedRows = event.detail.selectedRows;
        this.selectedCampaignVehicles = selectedRows.map(row => row.Id);
        //this.loadCampaignWorkTypes(); //TODO check this, you can not be loading worktypes everytime a campaign is selected
    }
    
    handleSecondaryCampaignCategoriesChange(event) {
        this.selectedCampaignCategories = event.detail.value;
        this.loadCampaignWorkTypes();
    }

    loadCampaignWorkTypes() {
        // Similar to Step 2, but for campaign vehicles
        // Implementation depends on specific requirements
      
         if (this.selectedCampaignCategories.length > 0 ) {
            this.isLoading = true;
            getSecondaryWorkTypesCampaigns({
                workOrderId: this.workOrder.Id,
                categorias: this.selectedCampaignCategories
            })
            .then(result => {
                this.campaignWorkTypes = result;
                this.isLoading = false;
            })
            .catch(error => {
                this.showToast('Error', error.body.message, 'error');
                this.isLoading = false;
            });
        } else {
            this.campaignWorkTypes = [];
        }
      
    }
    
    handleCampaignWorkTypeSelection(event) {
        //this.selectedCampaignWorkTypes = event.detail.selectedRows;
        //this.calculateCampaignTotalDuration();
        
        const selectedRows = event.detail.selectedRows;
        this.selectedCampaignWorkTypes = selectedRows.map(row => row.Id);
        console.log('selectedRows', selectedRows);
        console.log('this.selectedCampaignWorkTypes', this.selectedCampaignWorkTypes);
        this.calculateCampaignTotalDuration();
    }
    
    calculateCampaignTotalDuration() {
        // Similar to Step 2
        this.campaignTotalDuration = this.selectedCampaignWorkTypes.reduce((total, wtId) => {
            const wt = this.campaignWorkTypes.find(w => w.Id === wtId);
            return total + (wt?.EstimatedDuration || 0);
        }, 0);
    }
    
    saveCampaignWorkTypes() {
        // When there's no campaign selected
        if (this.selectedCampaignWorkTypes.length === 0) {
            
            if (this.campaignVehicles.length > 0) {
                //this.showToast('Selección de trabajos adicionales', 'Ningún trabajo adicional seleccionado!', 'info');
                this.isLoading = true;
                let campaignVehicleIds = this.campaignVehicles.map(row => row.Id);
                createTaskRejectingCampaigns({ 
                    workOrderId: this.workOrder.Id,
                    vehicleCampaignIds: campaignVehicleIds
                })
                .then(result => {
                    this.showToast('Trabajos de campañas', result, 'success');
                })
                .catch(error => {
                    this.showToast('Error', error.body.message, 'error');
                })
                .finally(() => {
                    this.isLoading = false;
                    this.loadSummaryData();
                    this.currentStep = 5;
                });
            
            }else {
                this.isLoading = false;
                this.loadSummaryData();
                this.currentStep = 5;
            }
            
           
            //this.currentStep = this.hasCampaign ? 4 : 3; 
       
            return;
        }
        
        this.isLoading = true;
        sendTrabajosSecundariosCampanas({
            workOrderId: this.workOrder.Id,
            workTypeIds: this.selectedCampaignWorkTypes,
            vehicleCampaignIds: this.selectedCampaignVehicles
        })
        .then(result => {
            console.log('Campaign work types result:', JSON.stringify(result));

            if (result.isSuccess) {
                this.showToast('Éxito', 'Tipos de trabajo secundarios de campana guardados correctamente', 'success');
                
                this.loadSummaryData();
                this.currentStep = 5;
            } else if (result.status === 'INSUFFICIENT_INVENTORY') {
                // Show inventory modal instead of proceeding
                this.insufficientInventory = result.insufficientInventory;
                this.otherWarehouseInventory = result.inventoryOtherWarehouses;
                this.showInventoryModal = true;
                console.log('Modal visibility:', this.showInventoryModal);
                console.log('Inventory Data:', JSON.parse(JSON.stringify(this.insufficientInventory)));
            }
        })
        .catch(error => {
            this.showToast('Error', error.body.message, 'error');
            //this.isLoading = false;
        })
        .finally(() => {
            this.isLoading = false;
        });
    }
    
    
    get hasSelectedCampaignVehicles() {
        return this.selectedCampaignVehicles.length > 0;
    }


    //Step 5 or summary data
    // Add these to your component's properties
    productRequiredColumns = [
        { label: 'Producto/Servicio', fieldName: 'productName', type: 'text' },
        { label: 'Código', fieldName: 'productCode', type: 'text' },
        { label: 'Cantidad Requerida', fieldName: 'quantityRequired', type: 'number' },
        { label: 'Inventario Disponible', fieldName: 'inventoryAvailable', type: 'boolean' },
        { label: 'Precio', fieldName: 'price', type: 'currency' }
    ];

    trabajosSecundariosSummaryProducts = [
        { label: 'Producto', fieldName: 'productName', type: 'text' },
        { label: 'Código', fieldName: 'productCode', type: 'text' },
        { label: 'Cantidad', fieldName: 'quantity', type: 'number' },
        { label: 'Inventario Disponible', fieldName: 'inventoryAvailable', type: 'boolean' },
        { label: 'Precio', fieldName: 'price', type: 'currency' }
    ];

    trabajosSecundariosSummaryWorkTypes = [
        { label: 'Tipo de Trabajo', fieldName: 'workTypeName', type: 'text' },
        //{ label: 'Producto', fieldName: 'productName', type: 'text' },
        //{ label: 'Código', fieldName: 'productCode', type: 'text' },
        //{ label: 'Cantidad', fieldName: 'quantity', type: 'number' },
        //{ label: 'Inventario Disponible', fieldName: 'inventoryAvailable', type: 'boolean' },
        //{ label: 'Precio', fieldName: 'price', type: 'currency' },
        { label: 'Duración', fieldName: 'duration', type: 'number' },
        { label: 'Tipo Duración', fieldName: 'durationType', type: 'text' }
    ];

    @track summaryData = {
        productRequired: [],
        workTypesWithProducts: [],
        workTypesWithoutProducts: [],
        isSuccess: true,
        status: ''
    };

    loadSummaryData() {
        this.isLoading = true;
        
        getWorkOrderSummaryData({ workOrderId: this.workOrder.Id })
            .then(result => {
                this.summaryData.isSuccess = result.isSuccess;
                this.summaryData.status = result.status;
                this.summaryData.workOrder = result.workOrder;
                this.summaryData.mainWorkType = result.mainWorkType;
                console.log('result.workOrder',result.workOrder);
                console.log('result.mainWorkType',result.mainWorkType);
                // Process ProductRequired
                this.summaryData.productRequired = result.productRequiredList.map(item => ({
                    Id: item.Id,
                    productName: item.Product2?.Name,
                    productCode: item.Product2?.ProductCode,
                    quantityRequired: item.QuantityRequired,
                    inventoryAvailable: item.inventarioDisponible__c,
                    price: item.Precio__c
                }));
                
                // Process TrabajosSecundarios
                const allWorkTypes = result.trabajosSecundariosList;
                this.summaryData.workTypesWithProducts = allWorkTypes
                    .filter(item => item.productoAdicional__c != null)
                    .map(item => ({
                        Id: item.Id,
                        workTypeName: item.nombreTipoTrabajo__c,
                        productName: item.productoAdicional__r?.Name,
                        productCode: item.productoAdicional__r?.ProductCode,
                        quantity: item.cantidadProductoAdicional__c,
                        inventoryAvailable: item.inventarioDisponible__c,
                        price: item.Precio__c,
                        duration: item.Duracion__c,
                        durationType: item.tipoDuracion__c
                    }));
                
                this.summaryData.workTypesWithoutProducts = allWorkTypes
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
                
                // Show status message if needed
                if (!result.isSuccess) {
                    this.showToast('Advertencia', result.status, 'warning');
                }
            })
            .catch(error => {
                this.showToast('Error', error.body?.message || 'Unknown error', 'error');
            })
            .finally(() => {
                this.isLoading = false;
            });
    }


    //Finishing step
    handleFinalize() {
        this.isLoading = true;
        updateWorkOrderStatus({ 
            workOrderId: this.workOrder.Id,
            newStatus: this.isRepuestosMode ? 'Cotización' : 'Aprobado temporal'
        })
        .then(() => {
            this.isCompleted = true;
            //this.workOrder.Status = 'Aprobado temporal';
            /*this.workOrder = {
                ...this.workOrder,
                Status: 'Aprobado temporal'
            };*/
            this.seeNavigationButtons = false;
            if (this.isRepuestosMode) this.showToast('Éxito', 'La orden de trabajo ha sido enviada a cotización', 'success');
            else this.showToast('Éxito', 'La orden de trabajo ha sido aprobada temporalmente', 'success');
             // Notify LDS that the record is stale
            notifyRecordUpdateAvailable([{recordId: this.recordId}]);
            //refreshApex(this.initialData);
            refreshApex(this.ot);
            //this.showToast('Work Order Status', this.workOrder.Status, 'info');
            if (this.calledFromFlujoPrioritario){
                this.finishSeleccionesFlujoPrioritario();
            }
        })
        .catch(error => {
            this.showToast('Error', this.getErrorMessage(error), 'error');
        })
        .finally(() => {
            this.isLoading = false;
        });
    }

    handleUpdateStatusEvidenciaRecepcion() {
        this.isLoading = true;
        
        updateWorkOrderStatus({ 
            workOrderId: this.workOrder.Id,
            newStatus: 'Inventario estado del vehiculo'
        })
        .then(() => {
            this.isCompleted = true;
            this.showToast('Éxito', 'La orden de trabajo ha sido actualizada a "Inventario estado del vehiculo"', 'success');
            // Notify LDS that the record is stale
            //getRecordNotifyChange([this.workOrder.Id]);
            notifyRecordUpdateAvailable([{recordId: this.recordId}]);
            refreshApex(this.initialData);
            refreshApex(this.ot);
            try{
                this.navigateToWorkOrder();
            }catch(e){
                console.log(e);
            }
            
        })
        .catch(error => {
            console.log(error);
            this.showToast('Error', this.getErrorMessage(error), 'error');
        })
        .finally(() => {
            this.isLoading = false;
        });
    }

    navigateToWorkOrder() {
        this[NavigationMixin.Navigate]({
            type: 'standard__recordPage',
            attributes: {
                recordId: this.workOrder.Id,
                objectApiName: 'WorkOrder',
                actionName: 'view'
            }
        }).catch(error => {
            // Fallback for mobile
            const mobileUrl = `one/one.app#/sObject/${this.workOrder.Id}/view`;
            if (window.sforce && window.sforce.one) {
                window.sforce.one.navigateToURL(mobileUrl);
            } else {
                window.open(`/${this.workOrder.Id}`, '_blank');
            }
        });
    }

    // Navigation
    nextStep() {
        if (this.currentStep === 1) {
            // [MODO REPUESTOS] Si es repuestos, saltar Paso 1
            if (this.isRepuestosMode) { this.currentStep = 2; return; }
            this.saveMainWorkType();
        } else if (this.currentStep === 2) {
            this.saveSecondaryWorkTypes();
        } else if (this.currentStep === 3) {
            this.saveAdditionalProducts();
        } else if (this.currentStep === 4) {
            this.saveCampaignWorkTypes();
            //this.loadSummaryData();
            //this.currentStep = 5;
        } else if (this.currentStep === 5) {
            if (this.isCompleted)
                this.showToast('Selección de trabajo finalizada', 'La orden de trabajo ya ha sido aprobada temporalmente', 'success');
            else
                this.handleFinalize();
        }
    }
    
    previousStep() {
        // [MODO REPUESTOS] No permitir volver al Paso 1 en corte de repuestos
        if (this.isRepuestosMode && this.currentStep === 2) { return; }
        if (this.currentStep > 1) {
            this.currentStep--;
        }
    }

    finishSeleccionesFlujoPrioritario() {
        try {
            const navigateNext = new FlowNavigationNextEvent();
            this.dispatchEvent(navigateNext);
            this.finishedFlujoPrioritario = true;
        } catch (error) {
           console.log(error);
            this.showToast('Error', this.getErrorMessage(error), 'error');
        }
    }


    
    // Helper methods
    showToast(title, message, variant) {
        this.dispatchEvent(new ShowToastEvent({
            title: title,
            message: message,
            variant: variant
        }));
    }
    
    // Getters for display
    get isStep1() {
        // [MODO REPUESTOS] En repuestos nunca se muestra Paso 1
        if (this.isRepuestosMode) { return false; }
        return this.currentStep === 1;
    }
    
    get isStep2() {
        return this.currentStep === 2;
    }
    
    get isStep3() {
        return this.currentStep === 3;
    }
    
    get isStep4() {
        // [MODO REPUESTOS] En repuestos nunca se muestra Paso 4 (campañas)
        if (this.isRepuestosMode) { return false; }
        if (this.currentStep === 4 && this.campaignVehicles.length === 0 && this.hasCampaign) {
            this.loadCampaignVehicles();
        }
        return this.currentStep === 4;
    }

    get isStep5() {
        return this.currentStep === 5;
    }
    

    get stepTitle() {
        switch(this.currentStep) {
            case 1: return 'Paso 1: Seleccionar tipo de trabajo principal';
            case 2: return 'Paso 2: Seleccionar tipos de trabajo secundarios';
            case 3: return 'Paso 3: Seleccionar productos adicionales';
            case 4: return 'Paso 4: Seleccionar trabajos de campaña';
            case 5: {
                if (this.seeGoWOButton)
                    return '';
                else
                    return this.isRepuestosMode ? 'Resumen de Productos y Trabajos - Enviar cotización' : 'Resumen de Productos y Trabajos - Aprobar temporalmente';
            }
            default: return '';
        }
    }
    
    get showNextButton() {
        return this.currentStep < 5 || (this.currentStep === 5 && !this.hasCampaign);
    }
    
    get nextButtonLabel() {
        return this.currentStep < 5 ? 'Siguiente' : ((this.isRepuestosMode) ? 'Enviar a cotización' : 'Aprobar temporalmente');
    }

    get isStepDisabled() {
        return this.currentStep === 1 || this.currentStep === 4 || this.currentStep === 5 || this.isLoading;
    }

    renderedCallback() {
        console.log('renderedCallBack');
        console.log('Modal visibility:', this.showInventoryModal);
        if (this.currentStep === 3 && this.products.length === 0 && !this.isLoading) {
            console.log('before loading Products');
            this.loadProducts();
            
            console.log('after loading Products', this.products.length);
        }
        /*if (this.currentStep === 4 && this.campaignVehicles.length === 0 && !this.isLoading) {
            console.log('before loading campaigns');
            this.loadCampaignVehicles();
            
            console.log('after loading campaigns', this.campaignVehicles.length);
        }*/
    }

    // Safe error message extraction
    getErrorMessage(error) {
        try {
            // First try the expected AuraHandledException structure
            if (error?.body?.message) {
                return error.body.message;
            }
            
            // Try Salesforce API error structure
            if (error?.body?.exceptionType) {
                return `${error.body.exceptionType}: ${error.body.message}`;
            }
            
            // Try raw string error
            if (typeof error === 'string') {
                return error;
            }
            
            // Try to stringify the whole error if none of the above worked
            return JSON.stringify(error, Object.getOwnPropertyNames(error));
        } catch (e) {
            // Fallback if even stringify fails
            return 'Unknown error occurred';
        }
    }

    
}