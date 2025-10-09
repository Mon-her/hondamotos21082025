import { api , wire, track, LightningElement} from "lwc";
import { getObjectInfo, getPicklistValues, getPicklistValuesByRecordType } from "lightning/uiObjectInfoApi";
import WO_OBJECT from '@salesforce/schema/WorkOrder';
import Motivos from '@salesforce/schema/WorkOrder.motivoNoSatisfaccion__c';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';
import LightningModal from "lightning/modal";

export default class TaAprobarEntregaVehiculoNS extends LightningModal {
    // Data is passed to apis via .open({ options: [] })
      @api options = [];
    
      @wire(getObjectInfo, { objectApiName: WO_OBJECT })
      WorkOrderMetadata;
    
      @wire(getPicklistValues, {
        recordTypeId: '$WorkOrderMetadata.data.defaultRecordTypeId',
        fieldApiName: Motivos
      })
      motivosNS;
      motivoSeleccionado;
      @track OtroMotivo;
      mostrarOtroMotivo = false;
    
      connectedCallback(){
        console.log('connectedCallback MODAL');
        console.log('motivosNS:'+this.motivosNS);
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
         
    }
      handleOptionClick() {
        console.log('Motivo:'+this.motivoSeleccionado);
        console.log('Valor otro motivo:'+this.OtroMotivo);
        
        var resultado = [];
        if(this.motivoSeleccionado!=null){
            console.log('se selecciona un motivo');
            if(this.motivoSeleccionado=='Otro'){
                console.log('se selecciona Otro');
                if(this.OtroMotivo!=null){
                    console.log('se indica el otro motivo');
                    resultado.push(this.motivoSeleccionado);
                    resultado.push(this.OtroMotivo);
                    this.close(resultado);
                }else{
                    console.log('no se selecciona otro motivo');
                    this.dispatchEvent(
                        new ShowToastEvent({
                            title: 'Error',
                            message: 'Debe indicar el otro motivo de no satisfacción',
                            variant: 'error'
                        })
                    );                
                }
            }else{
                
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