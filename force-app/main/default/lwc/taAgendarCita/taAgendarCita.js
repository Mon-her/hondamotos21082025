import { LightningElement, api, wire } from 'lwc';
import { getRecord, getFieldValue, notifyRecordUpdateAvailable } from 'lightning/uiRecordApi';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';
import LightningConfirm from 'lightning/confirm';
import agendarCitaTecnica from '@salesforce/apex/AutoScheduleServiceAppointment.agendarCitaTecnica';
import { CloseActionScreenEvent } from 'lightning/actions';

// Define fields to query
const FIELDS = [
    'ServiceAppointment.Id',
    'ServiceAppointment.Status',
    'ServiceAppointment.FSL__Scheduling_Policy_Used__c'
];

export default class TaAgendarCita extends LightningElement {
    @api recordId; // Service Appointment ID passed from the action
    isLoading = true;
    status;
    schedulingPolicyId;
    serviceAppointment;

    @wire(getRecord, { recordId: '$recordId', fields: FIELDS })
    wiredRecord({ error, data }) {
        console.log('data',data);
        if (data) {
            this.serviceAppointment = data;
            this.status = this.serviceAppointment.fields.Status.value;//getFieldValue(data, 'ServiceAppointment.Status');
            this.schedulingPolicyId = this.serviceAppointment.fields.FSL__Scheduling_Policy_Used__c.value;//getFieldValue(data, 'ServiceAppointment.FSL__Scheduling_Policy_Used__c');
            this.isLoading = false;
            
            // Check status immediately when data loads
            if (this.status !== 'Ninguno') {
                this.showToast('No se puede agendar', `El estado actual de la cita es "${this.status}". Solo se pueden agendar citas con estado "Ninguno".`, 'error');
                // Close the action after a delay
                setTimeout(() => {
                    this.closeAction();
                }, 3000);
            }
        } else if (error) {
            this.showToast('Error', 'Error al cargar los datos de la cita de servicio', 'error');
            console.error(error);
            this.isLoading = false;
        }
    }

    async handleConfirm() {
        if (this.status !== 'Ninguno') {
            this.showToast('No se puede agendar', `El estado actual de la cita es "${this.status}". Solo se pueden agendar citas con estado "Ninguno".`, 'error');
            return;
        }

        const confirmation = await LightningConfirm.open({
            message: '¿Está seguro que desea agendar esta cita técnica?',
            variant: 'headerless',
            label: 'Confirmar Agendamiento',
        });

        if (confirmation) {
            this.isLoading = true;
            try {
                await agendarCitaTecnica({
                    policyID: this.schedulingPolicyId,
                    appointmentId: this.recordId
                });
                
                // Notify the UI that the record has been updated
                await notifyRecordUpdateAvailable([this.recordId]);
                
                this.showToast('Éxito', 'La cita técnica ha sido agendada correctamente', 'success');
                this.isLoading = false;
                // Close the action after a delay
                setTimeout(() => {
                    this.closeAction();
                }, 2000);
            } catch (error) {
                this.showToast('Error', error.body.message || 'Error al agendar la cita técnica', 'error');
                console.error(error);
                this.isLoading = false;
            }
        }
    }

    showToast(title, message, variant) {
        this.dispatchEvent(new ShowToastEvent({
            title,
            message,
            variant,
        }));
    }

    closeAction() {
        // Close the action modal
        //const closeActionEvent = new CustomEvent('close');
        //this.dispatchEvent(closeActionEvent);

        this.dispatchEvent(new CloseActionScreenEvent());
    }
}