import { wire, api, LightningElement, track } from 'lwc';
//import basePath from "@salesforce/community/basePath";
import MyModal from "c/tallerRechazarOT";
import LightningConfirm from 'lightning/confirm';
import getTrabajoSecundario from '@salesforce/apex/WorkOrderApproval.getTrabajoSecundario';
import getProductosRequeridos from '@salesforce/apex/WorkOrderApproval.getProductosRequeridos';
import getOrdenTrabajo from '@salesforce/apex/WorkOrderApproval.getOrdenTrabajo';
import deleteSelectedProducts from '@salesforce/apex/WorkOrderApproval.deleteSelectedProducts';
import deleteSelectedTrabajosSecundarios from '@salesforce/apex/WorkOrderApproval.deleteSelectedTrabajosSecundarios';
import aprobarOrdenTrabajo from '@salesforce/apex/WorkOrderApproval.aprobarOrdenTrabajo';
import cancelarOrdenTrabajo from '@salesforce/apex/WorkOrderApproval.cancelarOrdenTrabajo';
import getProductosAdicionales from '@salesforce/apex/WorkOrderApproval.getProductosAdicionales';
import deleteProductosAdicionales from '@salesforce/apex/WorkOrderApproval.deleteProductosAdicionales';
import { FlowNavigationNextEvent } from 'lightning/flowSupport';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';

import { getRecord } from 'lightning/uiRecordApi';
import getProductRequiredRecords from '@salesforce/apex/WorkOrderApproval.getProductRequiredRecords';

const COLUMNS = [
        { label: 'Referencia', fieldName: 'referenciaProducto__c', type: 'text' },
        { label: 'Producto', fieldName: 'nombreProductoAdicional__c', type: 'text' },
        { label: 'Familia', fieldName: 'familiaProducto__c', type: 'text' },
        { 
            label: 'Cantidad', 
            fieldName: 'cantidadProductoAdicional__c', 
            type: 'number',
            editable: true,
            cellAttributes: { alignment: 'left' }
        },
        { label: 'Precio', fieldName: 'Precio__c', type: 'currency', cellAttributes: { alignment: 'left' } },
        { label: 'Total', fieldName: 'totalProductoAdicional__c', type: 'currency', cellAttributes: { alignment: 'left' } }
    ];

const WORK_TYPE_FIELDS = [
    'WorkOrder.WorkType.Name',
    'WorkOrder.WorkType.categoriaServicio__c',
    'WorkOrder.requiereCotizacionRepuestos__c'
];

export default class tallerAprobarOT extends LightningElement {
    @api WOID;
    @api recordId
    @track gridColumns = [
        {
            //initialWidth : 400,
            fixedWidth : 600,
            hideDefaultActions: true,
            label : 'Tipo de trabajo', 
            fieldName : 'nombreTipoTrabajo__c',
            wrapText: true,
            cellAttributes: {
                alignment: "left",
                style : 'font-weight:500; color:dodgerblue;'
            }
        },
        {
            initialWidth : 105,
            fixedWidth : 105,
            label : 'Duración (minutos)',
            fieldName : 'duracionMinutos__c',
            cellAttributes: {
                alignment: "left",
                style : 'color:dodgerblue;'
            }            
        },
        /*{
            initialWidth : 105,
            label : 'Requerido', 
            fieldName : 'Requerido__c',
            type: 'boolean',
            cellAttributes: {
                alignment: "center",
                style : 'color:dodgerblue;'
            }
        },*/
        {
            initialWidth : 100,
            label : 'Familia', 
            fieldName : 'FamiliaProducto__c',
            cellAttributes: {
                alignment: "left",
                style : 'color:gray;'
            }  
        },
        {
            fixedWidth : 500,
            wrapText: true,
            label : 'Producto', 
            fieldName : 'nombreProducto__c',
            cellAttributes: {
                alignment: "left",
                style : 'font-weight:500; color:gray;'
            }
        },
        {
            initialWidth : 100,
            label : 'Cantidad', 
            fieldName : 'QuantityRequired',
            cellAttributes: {
                alignment: "center",
                style : 'color:gray;'
            }  
        },
        {
            initialWidth : 100,
            label : 'Precio', 
            fieldName : 'Precio__c',
            type: 'currency',
            typeAttributes: { currencyCode: 'COP' },
            cellAttributes: {
                alignment: "center",
                style : 'color:gray;'
            }  
        },     
        {
            initialWidth : 100,
            label : 'Total', 
            fieldName : 'Total__c',
            type: 'currency',
            typeAttributes: { currencyCode: 'COP' },
            cellAttributes: {
                alignment: "center",
                style : 'color:gray;'
            }  
        }   
        
    ]
    @track gridColumnsProducts = [
        {
            //fixedWidth : 500,
            wrapText: true,
            label : 'Producto', 
            fieldName : 'nombreProducto__c',
            cellAttributes: {
                alignment: "left",
                style : 'font-weight:500; color:gray;'
            }
        },
        {
            initialWidth : 100,
            label : 'Cantidad', 
            fieldName : 'QuantityRequired',
            cellAttributes: {
                alignment: "center",
                style : 'color:gray;'
            }  
        },
        {
            initialWidth : 100,
            label : 'Precio', 
            fieldName : 'Precio__c',
            cellAttributes: {
                alignment: "center",
                style : 'color:gray;'
            }  
        },         
        {
            initialWidth : 100,
            label : 'Familia', 
            fieldName : 'FamiliaProducto__c',
            cellAttributes: {
                alignment: "left",
                style : 'color:gray;'
            }  
        }
    ]    

    

    @track gridData = [];
    @track gridDataProducts = [];
    @track gridSelectedRows = [];
    @track gridSelectedRowsProducts = [];
    @track gridExpandedRows = [];
    @track disableDeleteTSecundariosButton = true;
    //@track ShowDeleteButtonProducts = false;
    @track ShowBotonAprobar = false;
    @track OcultarElementos = false;
    @track OrdenTrabajo;
    @track GrandTotal=0;
    loadingFlag = true;
    resultadoNoAprobar;

    connectedCallback(){
        console.log('RecordId:'+this.recordId);
        //this.WOID = this.recordId;
        console.log('WOID:'+this.WOID);
        if(this.recordId==null && this.WOID!=null){
            this.recordId=this.WOID;
        }
        this.handleTrabajoSecundario();
        this.handleProductosRequeridos();
        this.getOrdenTrabajo();
    }
    getOrdenTrabajo(){
        //this.loadingFlag=true;
        getOrdenTrabajo({WOID : this.recordId})
        .then(result =>{
            const temp = JSON.parse(JSON.stringify(result));
            console.log('Orden de trabajo:'+temp['WorkOrderNumber']);
            this.OrdenTrabajo=temp;
            //validar el estado de la orden de trabajo
            console.log('status:'+temp['Status']);
            if(temp['Status']=='En proceso de aprobación del cliente'){
                console.log('En proceso de aprobacion...');
                this.OcultarElementos=true;
                this.gridColumns = this.gridColumns.filter(col => col.fieldName != 'Precio__c');
            }
        })
        .catch(error =>{
            console.error('error lwc:'+error);
        })
        .finally(() => {
            this.loadingFlag = false;
        });        
    }
    handleProductosRequeridos(){
        //this.loadingFlag=true;
        getProductosRequeridos({WOID : this.recordId})
        .then(result =>{
            const temp = JSON.parse(JSON.stringify(result));
            console.log('respuesta:'+temp);
            var tempArray = [];
            for(var i=0 ; i<temp.length ; i++){
                console.log('El ID es:'+temp[i]['Id']);
                /*var relatedProductRequired = temp[i]['Productos_requeridos__r'];
                if(relatedProductRequired){
                    // Mantener solo hijos con delta
                    relatedProductRequired = relatedProductRequired.filter(pr => (pr.PendienteDeOrden__c || 0) > 0);
                    temp[i]._children = relatedProductRequired;
                    delete temp[i].Productos_requeridos__r;
                }*/
                tempArray.push(temp[i].Id);
            }
            //this.gridExpandedRows = tempArray;
            this.gridDataProducts = temp;
            console.log('Productos requeridos adicionales...'+JSON.stringify(this.gridDataProducts));
            //console.log('ExpandedRecords:'+this.gridExpandedRows);
        })
        .catch(error =>{
            console.error('error lwc:'+error);
        })
        .finally(() => {
            this.loadingFlag = false;
        });        
    }
    handleTrabajoSecundario(){
        //this.loadingFlag=true;
        getTrabajoSecundario({WOID : this.recordId})
        .then(result =>{
            const temp = JSON.parse(JSON.stringify(result));
            console.log('respuesta:',temp);
            var tempArray = [];
            var sumatoria=0;
            for(var i=0 ; i<temp.length ; i++){
                // FILTRO DELTA: Solo 'En cotización' y PR con PendienteDeOrden__c > 0
                //temp = temp.filter(t => t.Estado__c === 'En cotización');

                console.log('El ID es:'+temp[i]['Id']);
                var relatedProductRequired = temp[i]['Productos_requeridos__r'];
                /*if(relatedProductRequired){
                    // Mantener solo hijos con delta
                    relatedProductRequired = relatedProductRequired.filter(pr => (pr.PendienteDeOrden__c || 0) > 0);
                    temp[i]._children = relatedProductRequired;
                    delete temp[i].Productos_requeridos__r;
                }*/
               if (relatedProductRequired) {
                    // Filter to keep only items with PendienteDeOrden__c > 0
                    relatedProductRequired = relatedProductRequired.filter(pr => {
                        // Explicit null/undefined check and type conversion for safety
                        const pendingValue = Number(pr.PendienteDeOrden__c) || 0;
                        return pendingValue > 0;
                    });
                    console.log('relatedProductRequired',relatedProductRequired);
                    // Only assign children if there are filtered items
                    if (relatedProductRequired.length > 0) {
                        temp[i]._children = relatedProductRequired;
                    } else {
                        temp[i]._children = []; // Explicit empty array if no matching items
                    }
                    console.log('temp[i]._children',temp[i]._children);
                    // Clean up the original relation
                    delete temp[i].Productos_requeridos__r;
                }

                console.log('Productos requeridos..'+relatedProductRequired);
                if(relatedProductRequired!=null){
                    console.log('Hay productos relacionados...');
                    //Hacer sumatoria de precio de productos relacionados
                    for(var j=0 ; j<relatedProductRequired.length ; j++){
                        sumatoria += relatedProductRequired[j].Precio__c;
                        console.log('la sumatoria va en :'+sumatoria);
                    }
                }
                tempArray.push(temp[i].Id);
            }
            this.GrandTotal = sumatoria;
            this.gridExpandedRows = tempArray;
            this.gridData = temp;
            //console.log('temp final data ...'+JSON.stringify(this.gridData));
            console.log('ExpandedRecords:'+this.gridExpandedRows);
        })
        .catch(error =>{
            console.error('error lwc:'+error);
        })
        .finally(() => {
            this.loadingFlag = false;
        });
    }
    /*handlerowProductSelection(event){
        const selecteddata = event.detail.selectedRows;
        console.log('Antiguo arreglo:'+this.gridSelectedRowsProducts);
        var tempArray = [];
        var contador = 0;
        for(var i=0 ; i<selecteddata.length ; i++){
            console.log('Producto...'+selecteddata[i].nombreProducto__c);
            console.log('Cantidad:'+selecteddata[i].QuantityRequired);
            tempArray.push(selecteddata[i].Id);
            contador++;
        }
        this.gridSelectedRowsProducts = tempArray;
        console.log('Nuevo Arreglo:'+this.gridSelectedRowsProducts);
        if(contador>0){
            this.ShowDeleteButtonProducts=true;
        }else{
            this.ShowDeleteButtonProducts=false;
        }
    }*/
    handlerowselection(event){
        const selecteddata = event.detail.selectedRows;
        console.log('Antiguo arreglo:'+this.gridSelectedRows);//JSON.stringify(selecteddata));
        var tempArray = [];
        var contador = 0;
        for(var i=0 ; i<selecteddata.length ; i++){
            console.log('Tipo de trabajo...'+selecteddata[i].nombreTipoTrabajo__c);
            console.log('Requerido:'+selecteddata[i].Requerido__c);
            if(selecteddata[i].Requerido__c==false){
                console.log('No es requerido...');
                tempArray.push(selecteddata[i].Id);
                contador++;
            }else if(selecteddata[i].Requerido__c==null){
                console.log('Producto seleccionado.');
            }else{
                this.dispatchEvent(
                    new ShowToastEvent({
                        title: 'Error',
                        message: 'El tipo de trabajo es REQUERIDO, no puede seleccionarlo.',//mensaje,//'Row selection is not allowed', 
                        variant: 'error'
                    })
                );
            }
        }
        this.gridSelectedRows = tempArray;
        console.log('Nuevo Arreglo:'+this.gridSelectedRows);
        if(contador>0){
            this.disableDeleteTSecundariosButton=false;
        }else{
            this.disableDeleteTSecundariosButton=true;
        }
    }
    /*async handleDeleteProducts(event){
        this.loadingFlag=true;
        const confirmation = await LightningConfirm.open({
            message: '¿Esta seguro que desea eliminar los productos requeridos seleccionados?',
            variant: 'header',
            label: 'Confirmación',
            theme: 'inverse',
        });
        if(confirmation==true){
            console.log('Se procede a borrar los productos requeridos :'+this.gridSelectedRowsProducts);
            //var wolis = this.gridSelectedRows;
            //console.log('wolis:'+wolis);
            deleteSelectedProducts({gridSelectedRows :this.gridSelectedRowsProducts})
            .then(result =>{
                const respuesta = JSON.parse(JSON.stringify(result));
                console.log('respuesta:'+respuesta);
                var tipoMensaje = 'success';
                if(respuesta.includes('ERROR')){
                    console.log('ERROR');
                    tipoMensaje='error';               
                }else if(respuesta.includes('WARNING')){
                    console.log('WARNING');
                    tipoMensaje='warning';
                }else{
                    this.ShowDeleteButtonProducts=false;
                    this.gridSelectedRowsProducts = [];
                    this.handleProductosRequeridos();
                }
                this.dispatchEvent(
                    new ShowToastEvent({
                        title: tipoMensaje,
                        message: respuesta,
                        variant: tipoMensaje
                    })
                );
            })
            .catch(error =>{
                console.error('error lwc:'+error);
                this.dispatchEvent(
                    new ShowToastEvent({
                        title: 'error',
                        message: error,
                        variant: 'error'
                    })
                );             
            })
            .finally(() => {
                this.loadingFlag = false;
            });            
        }else{
            this.loadingFlag=false;
        }
    }*/
    async handleDelete(event){
        this.loadingFlag=true;
        const confirmation = await LightningConfirm.open({
            message: '¿Esta seguro que desea eliminar los trabajos adicionales seleccionados?',
            variant: 'header',
            label: 'Confirmación',
            theme: 'inverse',
        });
        if(confirmation==true){
            console.log('Se procede a borrar los productos requeridos relacionados a los tipos de trabajo:'+this.gridSelectedRows);
            //var wolis = this.gridSelectedRows;
            //console.log('wolis:'+wolis);
            deleteSelectedTrabajosSecundarios({gridSelectedRows :this.gridSelectedRows})
            .then(result =>{
                const respuesta = JSON.parse(JSON.stringify(result));
                console.log('respuesta:'+respuesta);
                var tipoMensaje = 'success';
                if(respuesta.includes('ERROR')){
                    console.log('ERROR');
                    tipoMensaje='error';               
                }else if(respuesta.includes('WARNING')){
                    console.log('WARNING');
                    tipoMensaje='warning';
                }else{
                    this.disableDeleteTSecundariosButton=true;
                    this.gridSelectedRows = [];
                    this.handleTrabajoSecundario();
                }
                this.dispatchEvent(
                    new ShowToastEvent({
                        title: tipoMensaje,
                        message: respuesta,
                        variant: tipoMensaje
                    })
                );
            })
            .catch(error =>{
                console.error('error lwc:'+error);
                this.dispatchEvent(
                    new ShowToastEvent({
                        title: 'error',
                        message: error,
                        variant: 'error'
                    })
                );             
            })
            .finally(() => {
                this.loadingFlag = false;
            });            
        }else{
            this.loadingFlag=false;
        }
    }
    handleRefresh(){
        this.loadingFlag=true;
        console.log('RecordId:'+this.recordId);
        //this.WOID = this.recordId;
        console.log('WOID:'+this.WOID);
        if(this.recordId==null && this.WOID!=null){
            this.recordId=this.WOID;
        }
        this.handleTrabajoSecundario();
        this.handleProductosRequeridos();
        this.dispatchEvent(
            new ShowToastEvent({
                title: 'Info',
                message: 'Pantalla refrescada',
                variant:'info'
            })
        );        
    }
    async handlerSaveOrder(event){
        console.log('La firma es:'+this.imgSrc);
        this.loadingFlag=true;
        const confirmation = await LightningConfirm.open({
            message: 'A continuación realizará la aprobación de la orden de trabajo. ¿Esta seguro que desea continuar?',
            variant: 'header',
            label: 'Aprobar Orden de Trabajo',
            theme: 'inverse',
        });
        if(confirmation==true){
            console.log('Se procede a aprobar la orden de trabajo :'+this.OrdenTrabajo.WorkOrderNumber);
            aprobarOrdenTrabajo({WOID : this.recordId, Firma : this.imgSrc})
            .then(result =>{
                const respuesta = JSON.parse(JSON.stringify(result));
                console.log('respuesta:'+respuesta);
                var tipoMensaje = 'success';
                if(respuesta.includes('ERROR')){
                    console.log('ERROR');
                    tipoMensaje='error';               
                }else if(respuesta.includes('WARNING')){
                    console.log('WARNING');
                    tipoMensaje='warning';
                }else{
                    //this.ShowDeleteButtonProducts=false;
                    this.ShowBotonAprobar=false;
                    this.disableDeleteTSecundariosButton=true;
                    //location.reload();
                    this.nextFlow();
                }
                this.dispatchEvent(
                    new ShowToastEvent({
                        title: tipoMensaje,
                        message: respuesta,
                        variant: tipoMensaje
                    })
                );
            })
            .catch(error =>{
                console.error('error lwc:'+error);
                console.log('error', error);
                this.dispatchEvent(
                    new ShowToastEvent({
                        title: 'error',
                        message: error,
                        variant: 'error'
                    })
                );             
            })
            .finally(() => {
                this.loadingFlag = false;
            });            
        }else{
            this.loadingFlag=false;
        }

    }      
    async handlerCancelOrder(event){
        this.resultadoNoAprobar = await MyModal.open();
        console.log('Resultado: '+this.resultadoNoAprobar);
        var solicitarAjustes=false;
        var motivo='';
        var otroMotivo='';
        if(this.resultadoNoAprobar.length>2){
            solicitarAjustes = this.resultadoNoAprobar[0];
            motivo = this.resultadoNoAprobar[1];
            otroMotivo = this.resultadoNoAprobar[2];
        }else{
            solicitarAjustes = this.resultadoNoAprobar[0];
            motivo = this.resultadoNoAprobar[1];
        }
        if(this.resultadoNoAprobar!=null){
            this.loadingFlag = false;
            console.log('Se procede a cancelar la orden de trabajo :'+this.OrdenTrabajo.WorkOrderNumber);
            cancelarOrdenTrabajo({WOID : this.recordId, motivo : motivo, otroMotivo : otroMotivo, solicitarAjustes : solicitarAjustes })
            .then(result =>{
                const respuesta = JSON.parse(JSON.stringify(result));
                console.log('respuesta:'+respuesta);
                var tipoMensaje = 'success';
                if(respuesta.includes('ERROR')){
                    console.log('ERROR');
                    tipoMensaje='error';               
                }else if(respuesta.includes('WARNING')){
                    console.log('WARNING');
                    tipoMensaje='warning';
                }else{
                    //this.ShowDeleteButtonProducts=false;
                    this.ShowBotonAprobar=false;
                    this.disableDeleteTSecundariosButton=true;
                    //location.reload();
                    this.nextFlow();
                }
                this.dispatchEvent(
                    new ShowToastEvent({
                        title: tipoMensaje,
                        message: respuesta,
                        variant: tipoMensaje
                    })
                );
            })
            .catch(error =>{
                console.error('error lwc:'+error);
                this.dispatchEvent(
                    new ShowToastEvent({
                        title: 'error',
                        message: error,
                        variant: 'error'
                    })
                );             
            })
            .finally(() => {
                this.loadingFlag = false;
            });         
        }else{
            this.loadingFlag=false;
        }

    }    
    saveSignature() {
        const pad = this.template.querySelector("c-signature-pad");
        if (pad) {
          const dataURL = pad.getSignature();
          if (dataURL) {
            // At this point you can consume the signature, for example by saving
            // it to disk or uploading it to a Salesforce org/record.
            // Here we just preview it in an image tag.
            this.imgSrc = dataURL;
            console.log('La firma es:'+this.imgSrc);
            this.ShowBotonAprobar=true;
          }
        }
    }
      clearSignature() {
        const pad = this.template.querySelector("c-signature-pad");
        if (pad) {
          pad.clearSignature();
        }
        this.imgSrc = null;
        this.ShowBotonAprobar=false;
      }      
    getCurrentExpandedRows() {
        const treegrid = this.template.querySelector('.lgc-example-treegrid');
        this.currentExpandedRows = treegrid.getCurrentExpandedRows().toString();
    }
    
    nextFlow() {
        const nextEvent = new FlowNavigationNextEvent();
        this.dispatchEvent(nextEvent);
    }


    //Methods to load and update productosAdicionales
    @track productosAdicionales = [];
    @track selectedRowsAdicionales = [];
    @track hasSelectedRowsAdicionales = false;
    @track GrandTotalAdicionales=0;
    columnsAdicionales = COLUMNS;

    // Load additional products when component loads
    @wire(getProductosAdicionales, { WOID: '$recordId' })
    wiredProductosAdicionales({ error, data }) {
        if (data) {
            // FILTRO DELTA: Solo productos adicionales con PendienteDeOrden__c > 0
            //data = data.filter(d => (d.PendienteDeOrden__c || 0) > 0);

            this.productosAdicionales = data;
            this.error = undefined;
            console.log('data',data);
            var sumatoria=0;
            for(var i=0 ; i<data.length ; i++){
                        let tot = (data[i].totalProductoAdicional__c != null ? data[i].totalProductoAdicional__c : (data[i].Precio__c || 0) * (data[i].PendienteDeOrden__c || 0));
                        sumatoria += tot;
                        console.log('la sumatoria va en :'+sumatoria);
            }
            this.GrandTotalAdicionales = sumatoria;

        } else if (error) {
            this.error = error;
            this.productosAdicionales = undefined;
            console.log(error);
            this.showToast('Error', 'Error al cargar productos adicionales', 'error');
        }
        this.loadingFlag = false;
    }

    // Handle row selection
    handleRowSelectionAdicionales(event) {
        //this.selectedRowsAdicionales = event.detail.selectedRows;
        this.selectedRowsAdicionales = event.detail.selectedRows.map(row => row.Id);
        this.hasSelectedRowsAdicionales = this.selectedRowsAdicionales.length > 0;
    }

    // Handle delete button click
    async handleDeleteSelected() {
       
        
        const confirmation = await LightningConfirm.open({
            message: '¿Esta seguro que desea eliminar los trabajos adicionales seleccionados?',
            variant: 'header',
            label: 'Confirmación',
            theme: 'inverse',
        });

        if (confirmation==true) {
            this.loadingFlag = true;
            
            // Get just the IDs of selected records
            //const recordIdsToDelete = this.selectedRowsAdicionales.map(row => row.Id);
            
            try {
                //await deleteProductosAdicionales({ recordIds: recordIdsToDelete });
                console.log(this.selectedRowsAdicionales);
                await deleteProductosAdicionales({ recordIds: this.selectedRowsAdicionales });
                
                this.showToast('Éxito', 'Registros eliminados correctamente', 'success');
                this.selectedRowsAdicionales = [];
                this.hasSelectedRowsAdicionales = false;
                
                // Refresh the data
                this.loadingFlag = true;
                const result = await getProductosAdicionales({ WOID: this.recordId });
                this.productosAdicionales = result;
                
            } catch (error) {
                this.showToast('Error', error.body.message, 'error');
            } finally {
                this.loadingFlag = false;
            }
        }
    }


    get disableDeleteButton() {
        return !this.hasSelectedRowsAdicionales || this.selectedRowsAdicionales.length == 0;
    }
   
    // Show toast message
    showToast(title, message, variant) {
        const evt = new ShowToastEvent({
            title: title,
            message: message,
            variant: variant
        });
        this.dispatchEvent(evt);
    }


    //Code for product required
    @track workTypeInfo = {};
    @track requiereCotizacionRepuestos = false;
    @track PRGrandTotal=0;
    columnsProductRequired = [
        { label: 'Referencia', fieldName: 'productCode', type: 'text' },
        { label: 'Producto', fieldName: 'productName', type: 'text' },
        { label: 'Familia', fieldName: 'family', type: 'text' },
        { label: 'Cantidad', fieldName: 'quantity', type: 'number' },
        { label: 'Precio', fieldName: 'price', type: 'currency', typeAttributes: { currencyCode: 'COP' } },
        { label: 'Total', fieldName: 'total', type: 'currency', typeAttributes: { currencyCode: 'COP' } }
    ];

    // Get WorkType info
    @wire(getRecord, { recordId: '$recordId', fields: WORK_TYPE_FIELDS })
    wiredWorkType({ error, data }) {
        console.log('wiredWorkType.data',data);
        console.log('wiredWorkType.error',error);
        if (data) {
            this.workTypeInfo = {
                workTypeName: data.fields.WorkType.value.fields.Name.value,
                workTypeCategoriaServicio: data.fields.WorkType.value.fields.categoriaServicio__c.value
            };
            this.requiereCotizacionRepuestos = data.fields.requiereCotizacionRepuestos__c.value == 'Si' ? true : false;
            this.error = undefined;
        } else if (error) {
            this.error = error;
            this.workTypeInfo = {};
        }
    }

    // Get ProductRequired records
    @wire(getProductRequiredRecords, { workOrderId: '$recordId' })
    wiredProducts({ error, data }) {
        //this.isLoading = false;
        console.log('wiredProducts.data',data);
        console.log('wiredProducts.error',error);
        if (data) {
            this.products = data;
            this.error = undefined;
            
            console.log('data jsoned', JSON.parse(JSON.stringify(data)));
            //Hacer sumatoria de precio de productos requeridos del tipo de trabajo principal
            let sumatoria = 0;
            for(var j=0 ; j<data.length ; j++){
                sumatoria += data[j].total;
                console.log('la sumatoria de PRs va en :'+sumatoria);
            }
            this.PRGrandTotal = sumatoria;
            

        } else if (error) {
            this.error = error;
            this.products = [];
        }
    }
    
    get hasProducts() {
        return this.products && this.products.length > 0;
    }

    get hasWorkTypeInfo() {
        return this.workTypeInfo && this.workTypeInfo.workTypeName;
    }

     // Computed property for the grand total
    get grandGranTotal() {
        return (this.PRGrandTotal || 0) + 
               (this.GrandTotal || 0) + 
               (this.GrandTotalAdicionales || 0);
    }
}