import { wire, api, LightningElement, track } from 'lwc';
//import basePath from "@salesforce/community/basePath";
import MyModal from "c/taAprobarEntregaVehiculoNS";
import LightningConfirm from 'lightning/confirm';
import getTrabajoSecundario from '@salesforce/apex/TA_AprobarEntregaVehiculo.getTrabajoSecundario';

import getOrdenTrabajo from '@salesforce/apex/TA_AprobarEntregaVehiculo.getOrdenTrabajo';
import TIEMPOMUERTO from '@salesforce/label/c.Taller_TiempoMuertoCitaServicio';

import aprobarEntrega from '@salesforce/apex/TA_AprobarEntregaVehiculo.aprobarEntregaSatisfaccion';
import aprobarEntregaNS from '@salesforce/apex/TA_AprobarEntregaVehiculo.aprobarEntregaNoSatisfaccion';

import { FlowNavigationNextEvent } from 'lightning/flowSupport';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';

import { getRecord } from 'lightning/uiRecordApi';
import { refreshApex } from '@salesforce/apex';



const WORK_TYPE_FIELDS = [
    'WorkOrder.WorkType.Name',
    'WorkOrder.WorkType.categoriaServicio__c',
    'WorkOrder.requiereCotizacionRepuestos__c'
];

export default class taAprobarEntregaVehiculo extends LightningElement {
    @api WOID;
    @api recordId
    @track gridColumns = [
        {
            //initialWidth : 500,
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
            //initialWidth : 150,
            label : 'Duración (mins)',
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
        },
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
        } */  
        
    ]
    
    tiempoMuerto = TIEMPOMUERTO;

    @track gridData = [];
    
    @track gridSelectedRows = [];
    @track gridSelectedRowsProducts = [];
    @track gridExpandedRows = [];
    @track disableDeleteTSecundariosButton = true;
    //@track ShowDeleteButtonProducts = false;
    @track ShowBotonAprobar = false;
    @track OcultarElementos = false;
    @track OrdenTrabajo;
    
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
            this.showToast('Error al obtener la Orden de Trabajo', error,'error');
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
            
            this.gridData = temp;
            
            
        })
        .catch(error =>{
            console.error('error lwc:'+error);
            this.showToast('Error al obtener los Trabajos Adicionales', error,'error');
        })
        .finally(() => {
            this.loadingFlag = false;
        });
    }
  

    async handlerAprobar(event){
        console.log('La firma es:'+this.imgSrc);
        this.loadingFlag=true;
        
            console.log('Se procede a aprobar la entrega de vehículo :'+this.OrdenTrabajo.WorkOrderNumber);
            aprobarEntrega({WOID : this.recordId, Firma : this.imgSrc})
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
                    //notifyRecordUpdateAvailable([{ recordId: this.recordId }]);
                    refreshApex(this.OrdenTrabajo);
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
        

    }      
    async handlerAprobarNS(event){
        this.resultadoNoAprobar = await MyModal.open();
        console.log('Resultado: '+this.resultadoNoAprobar);
        var motivo='';
        var otroMotivo='';
        if(this.resultadoNoAprobar.length>1){
            motivo = this.resultadoNoAprobar[0];
            otroMotivo = this.resultadoNoAprobar[1];
        }else{
            motivo = this.resultadoNoAprobar[0];
        }
        if(this.resultadoNoAprobar!=null){
            this.loadingFlag = true;
            console.log('Se procede a cancelar la orden de trabajo :'+this.OrdenTrabajo.WorkOrderNumber);
            aprobarEntregaNS({WOID : this.recordId, Firma : this.imgSrc, motivo : motivo, otroMotivo : otroMotivo })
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
                    this.ShowBotonAprobar=false;
                    refreshApex(this.OrdenTrabajo);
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
   
    
    nextFlow() {
        const nextEvent = new FlowNavigationNextEvent();
        this.dispatchEvent(nextEvent);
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
            
            this.error = undefined;
        } else if (error) {
            this.error = error;
            this.workTypeInfo = {};
        }
    }

    get hasWorkTypeInfo() {
        return this.workTypeInfo && this.workTypeInfo.workTypeName;
    }

    
}