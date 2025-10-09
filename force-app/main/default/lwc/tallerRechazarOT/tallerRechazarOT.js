import { api , wire, track, LightningElement} from "lwc";
import { getObjectInfo, getPicklistValues, getPicklistValuesByRecordType } from "lightning/uiObjectInfoApi";
import WO_OBJECT from '@salesforce/schema/WorkOrder';
import Motivos from '@salesforce/schema/WorkOrder.motivoRechazo__c';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';
import LightningModal from "lightning/modal";

export default class MyModal extends LightningModal {
  // Data is passed to apis via .open({ options: [] })
  @api options = [];

  @wire(getObjectInfo, { objectApiName: WO_OBJECT })
  WorkOrderMetadata;

  @wire(getPicklistValues, {
    recordTypeId: '$WorkOrderMetadata.data.defaultRecordTypeId',
    fieldApiName: Motivos
  })
  motivosRechazo;
  motivoSeleccionado;
  @track OtroMotivo;
  mostrarOtroMotivo = false;
  @track solicitarAjustes;

  connectedCallback(){
    console.log('connectedCallback MODAL');
    console.log('motivosRechazo:'+this.motivosRechazo);
  }  
  handleDismiss(){
    this.close();
  }
  handleChange(event) {
    if(event.target.name=='motivos'){
        this.motivoSeleccionado = event.detail.value;
        console.log('motivoSeleccionado:'+this.motivoSeleccionado);
        if(this.motivoSeleccionado=='Otro'){
            this.mostrarOtroMotivo=true;
        }else{
            this.mostrarOtroMotivo=false;
        }
    }
    if(event.target.name=='OtroMotivo'){
        this.OtroMotivo = event.detail.value;
    }
    if(event.target.name=='solicitarAjustes'){
        console.log('Solicitud de ajustes:'+event.target.checked);
        this.solicitarAjustes = event.target.checked;
    }    
}
  handleOptionClick() {
    console.log('Motivo:'+this.motivoSeleccionado);
    console.log('Valor otro motivo:'+this.OtroMotivo);
    console.log('solicitarAjustes:'+this.solicitarAjustes);
    var resultado = [];
    if(this.motivoSeleccionado!=null){
        console.log('se selecciona un motivo');
        if(this.motivoSeleccionado=='Otro'){
            console.log('se selecciona Otro');
            if(this.OtroMotivo!=null){
                console.log('se indica el otro motivo');
                resultado.push(this.solicitarAjustes);
                resultado.push(this.motivoSeleccionado);
                resultado.push(this.OtroMotivo);
                this.close(resultado);
            }else{
                console.log('no se selecciona otro motivo');
                this.dispatchEvent(
                    new ShowToastEvent({
                        title: 'Error',
                        message: 'Debe indicar el otro motivo de rechazo',
                        variant: 'error'
                    })
                );                
            }
        }else{
            resultado.push(this.solicitarAjustes);
            resultado.push(this.motivoSeleccionado);
            console.log('No se selecciona opcion otro');
            this.close(resultado);
        }
    }else{
        this.dispatchEvent(
            new ShowToastEvent({
                title: 'Error',
                message: 'Debe seleccionar un motivo de rechazo',
                variant: 'error'
            })
        );
    }
    
  }
}