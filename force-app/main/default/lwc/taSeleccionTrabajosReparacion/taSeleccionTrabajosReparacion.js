import { LightningElement, api, wire, track } from 'lwc';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';
import getInitialData from '@salesforce/apex/TA_SeleccionTrabajosProductos.getInitialData';
import getWorkTypes from '@salesforce/apex/TA_SeleccionTrabajosReparacion.getWorkTypes';
import sendMainWorkType from '@salesforce/apex/TA_SeleccionTrabajosProductos.sendMainWorkType';
import getSecondaryWorkTypes from '@salesforce/apex/TA_SeleccionTrabajosReparacion.getSecondaryWorkTypes';
import sendTrabajosSecundarios from '@salesforce/apex/TA_SeleccionTrabajosProductos.sendTrabajosSecundarios';

import getWorkOrderSummaryData from '@salesforce/apex/TA_SeleccionTrabajosProductos.getWorkOrderSummaryData';
import updateWorkOrderStatus from '@salesforce/apex/TA_SeleccionTrabajosProductos.updateWorkOrderStatus';

import { getObjectInfo, getPicklistValuesByRecordType } from 'lightning/uiObjectInfoApi';
import WORK_ORDER_OBJECT from '@salesforce/schema/WorkOrder';
import CATEGORIA_SERVICIO_FIELD from '@salesforce/schema/WorkOrder.categoriaServicio__c';
import { NavigationMixin } from 'lightning/navigation';
import { refreshApex } from '@salesforce/apex';
import { getRecord, getFieldValue, notifyRecordUpdateAvailable } from 'lightning/uiRecordApi';

import STATUS_FIELD from '@salesforce/schema/WorkOrder.Status';
import NUMBER_FIELD from '@salesforce/schema/WorkOrder.WorkOrderNumber';
import CATEGORIA_FIELD from '@salesforce/schema/WorkOrder.categoriaServicio__c';
import REQUIERECOTIZACIONREPUESTOS_FIELD from '@salesforce/schema/WorkOrder.requiereCotizacionRepuestos__c';
const fields = [STATUS_FIELD, NUMBER_FIELD, CATEGORIA_FIELD, REQUIERECOTIZACIONREPUESTOS_FIELD];


export default class TASeleccionTrabajosReparacion extends NavigationMixin(LightningElement) {
     objectInfo;
    currentPageReference;
    @api recordId; // Service Appointment ID
     @api workOrderNumber; // Can be passed when action is invoked
    
    // Data from server
    @track initialData;
    @track workOrder = {};
    @track asset = {};
    @track location = {Name:''};
    @track taller = {Name:''};
    @track mainWorkType = {Name:''};
    @track hasCampaign = false;
    workOrderRecordTypeDevName = '';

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
                
                this.hasLoadedData = true;
                this.initialData = data;
                this.workOrder = data.workOrder;
                
                this.asset = data.asset;
                this.location = data.bodega;
                this.taller = data.taller;
                this.mainWorkType = data.tipoTrabajoPrincipal;
                
                
                this.hasCampaign = data.hasCampaign;
                this.workOrderRecordTypeDevName = data.recordTypeDevName;
                console.log('asset', this.asset);
                console.log('workOrder', this.workOrder);
                this.showLookupComponent = false;
                this.showMainComponent = true;
 
             
               if (this.workOrder.Status != 'Vehículo Asignado' || this.workOrderRecordTypeDevName != 'TallerAutoLyPValoracion'){
                    //this.loadSummaryData();
                    this.isCompleted = true;
                    this.currentStep = 3;

                    this.seeGoWOButton = true;
                    this.seeNavigationButtons = false;

                    this.showToast('Información', 'Esta orden de trabajo no está en Vehículo Asignado o no es de Valoración de LyP', 'info');
                }else{
                    // Set default values for Step 1
                    /*if (this.workOrder.categoriaServicio__c) {
                        this.selectedCategoriaServicio = this.workOrder.categoriaServicio__c;
                        this.loadWorkTypes();
                    }*/
                   
                }
               
                this.isLoading = false;
            } else if (error) {
                console.error('Error loading initial data:', error);
                 const errorMessage = this.getErrorMessage(error);
                this.showToast('Error', errorMessage, 'error');
            }
       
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
                //notifyRecordUpdateAvailable([{ recordId: this.recordId }]);
                //refreshApex(this.ot);
                console.log('Fin de result.isSuccess de saveMainWorkType');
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
            console.log('finally de saveMainWorkType');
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
            
            //if (this.hasCampaign) this.loadSummaryData();
            this.loadSummaryData();
            //this.currentStep = 3; 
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
            modoRepuestos: false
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
                this.loadSummaryData();
                //this.currentStep = 3;
                //if (this.currentStep==5) this.loadSummaryData();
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
                this.currentStep = 3;
            });
    }


    //Finishing step
    handleFinalize() {
        this.isLoading = true;
        updateWorkOrderStatus({ 
            workOrderId: this.workOrder.Id,
            newStatus: 'Cotización'
        })
        .then(() => {
            this.isCompleted = true;
            //this.workOrder.Status = 'Aprobado temporal';
            /*this.workOrder = {
                ...this.workOrder,
                Status: 'Aprobado temporal'
            };*/
            this.seeNavigationButtons = false;
            this.showToast('Éxito', 'La orden de trabajo ha sido enviada a cotización', 'success');
           
             // Notify LDS that the record is stale
            //notifyRecordUpdateAvailable([{recordId: this.recordId}]);
            //refreshApex(this.ot);
            this.seeGoWOButton = true;
        })
        .catch(error => {
            this.showToast('Error', this.getErrorMessage(error), 'error');
        })
        .finally(() => {
            this.isLoading = false;
            
        });
    }

    /*handleUpdateStatusEvidenciaRecepcion() {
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
    }*/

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
            this.saveMainWorkType();
        } else if (this.currentStep === 2) {
            console.log('next Step currentStep = 2 antes de saveSecondaryWorkTypes');
            this.saveSecondaryWorkTypes();
            console.log('next Step currentStep = 2 despues de saveSecondaryWorkTypes');
        } else if (this.currentStep === 3) {
            if (this.isCompleted)
                this.showToast('Selección de trabajo finalizada', 'La orden de trabajo ya ha sido enviada a cotización', 'success');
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
        //if (this.isRepuestosMode) { return false; }
        return this.currentStep === 1;
    }
    
    get isStep2() {
        return this.currentStep === 2;
    }
    
    get isStep3() {
        return this.currentStep === 3;
    }
    

    get stepTitle() {
        switch(this.currentStep) {
            case 1: return 'Paso 1: Seleccionar tipo de trabajo principal';
            case 2: return 'Paso 2: Seleccionar tipos de trabajo secundarios';
            case 3: {
                if (this.seeGoWOButton)
                    return '';
                else
                    return 'Resumen de Productos y Trabajos - Enviar a cotización';
            }
            default: return '';
        }
    }
    
    get showNextButton() {
        return this.currentStep < 3;
    }
    
    get nextButtonLabel() {
        return this.currentStep < 3 ? 'Siguiente' : 'Enviar a cotización' ;
    }

    get isStepDisabled() {
        return this.currentStep === 1 || this.currentStep === 3 || this.isLoading;
    }

    renderedCallback() {
        console.log('renderedCallBack');
               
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