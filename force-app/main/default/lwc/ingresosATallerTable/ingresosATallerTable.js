import { LightningElement, api, wire, track } from 'lwc';
import getIngresosForWorkOrder from '@salesforce/apex/TallerAuto_IngresoATallerController.getIngresosForWorkOrder';
import { CloseActionScreenEvent } from 'lightning/actions';


const desktopColumns = [
    /*{ label: 'Name', fieldName: 'Name', type: 'text' },*/
    { label: 'Fecha de Asistencia', fieldName: 'Fecha_de_asistencia__c', type: 'date' },
    /*{ label: 'Número de Documento', fieldName: 'Numero_de_documento__c', type: 'text' },*/
    { label: 'Quien Atiende el Vehículo', fieldName: 'Quien_atiende_el_vehiculo__c', type: 'text' },
    { label: 'Servicio Prestado', fieldName: 'Servicio_prestado__c', type: 'text', initialWidth: 200/*, wrapText: true*/ },
    { label: 'Notas', fieldName: 'Notas__c', type: 'text' },
    /*{ label: 'Tipo de Vehículo', fieldName: 'Tipo_de_Vehiculo__c', type: 'picklist' },*/
    /*{ label: 'Fecha de Factura', fieldName: 'Fecha_de_Factura__c', type: 'date' },*/
    { label: 'Valor Neto', fieldName: 'Valor_neto__c', type: 'currency' },
    { label: 'Detalles', type: 'button', 
        typeAttributes: {
            label: 'Ver',
            name: 'view_details',
            variant: 'brand'
        }
    }
];

const mobileColumns = [
    { label: 'Fecha de Asistencia', fieldName: 'Fecha_de_asistencia__c', type: 'date' },
    /*{ label: 'Quien Atiende el Vehículo', fieldName: 'Quien_atiende_el_vehiculo__c', type: 'text' },*/
    { label: 'Servicio Prestado', fieldName: 'Servicio_prestado__c', type: 'text'/*,wrapText: true*/ },
    { label: 'Notas', fieldName: 'Notas__c', type: 'text' },
    { label: 'Detalles', type: 'button', 
        typeAttributes: {
            label: 'Ver',
            name: 'view_details',
            variant: 'brand'
        }
    }
];

export default class IngresosATallerTable extends LightningElement {
    @api recordId; // The Work Order ID passed from the record page
    @api objectApiName;
    ingresos = [];
    error;
    @track columns = [];

    @track selectedRecordId = null; // To store the selected record ID
    @track isModalOpen = false; // To control modal visibility

    @wire(getIngresosForWorkOrder, { workOrderId: '$recordId' })
    wiredIngresos({ data, error }) {
        if (data) {
            this.ingresos = data;
            this.error = undefined;
        } else if (error) {
            this.error = error;
            this.ingresos = [];
        }
    }

    connectedCallback() {
        if (this.recordId) {
            console.log('Record Id:', this.recordId);
            // Perform any additional logic with the recordId here
        } else {
            console.error('No recordId passed to the quick action.');
        }

        // Determine columns based on screen size
        this.columns = window.innerWidth <= 768 ? mobileColumns : desktopColumns;
    }

    handleClose(e) {
        // Close the modal window and display
        this.dispatchEvent(new CloseActionScreenEvent());
      }

      handleRowAction(event) {
        const actionName = event.detail.action.name;
        const row = event.detail.row;
        if (actionName === 'view_details') {
            this.selectedRecordId = row.Id; // Set the record ID
            this.isModalOpen = true; // Open the modal
        }
    }

    closeModal() {
        this.isModalOpen = false; // Close the modal
    }
}