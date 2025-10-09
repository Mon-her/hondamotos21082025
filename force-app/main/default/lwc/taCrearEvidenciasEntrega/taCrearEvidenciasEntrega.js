import { LightningElement, api, wire } from 'lwc';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';
import { CloseActionScreenEvent } from 'lightning/actions';
import { getObjectInfo, getPicklistValuesByRecordType } from 'lightning/uiObjectInfoApi';
import { createRecord } from 'lightning/uiRecordApi';
import { getRecord, getFieldValue } from 'lightning/uiRecordApi';
import EVIDENCIA_RECEPCION_OBJECT from '@salesforce/schema/EvidenciaRecepcion__c';
import PARTE_VEHICULO_FIELD from '@salesforce/schema/EvidenciaRecepcion__c.parteVehiculo__c';
import WORK_ORDER_OBJECT from '@salesforce/schema/WorkOrder';
import STATUS_FIELD from '@salesforce/schema/WorkOrder.Status';

export default class TaCrearEvidenciasEntrega extends LightningElement {
    @api recordId; // Work Order ID
    recordTypeName = 'Estado de entrega';

    // Data properties
    picklistValues = [];
    createdRecords = [];
    isLoading = true;
    isCreating = false;
    workOrderStatus = '';
    showError = false;
    errorMessage = '';

    // Get Work Order status
    @wire(getRecord, { 
        recordId: '$recordId', 
        fields: [STATUS_FIELD] 
    })
    wiredWorkOrder({ error, data }) {
        if (data) {
            this.workOrderStatus = getFieldValue(data, STATUS_FIELD);
            console.log('Inside WiredWorkOrer');
            // Check if Work Order is in correct status
            if (this.workOrderStatus !== 'Preliquidación') {
                this.showError = true;
                this.errorMessage = `La Orden de Trabajo no está en estado "Preliquidación". Estado actual: ${this.workOrderStatus}`;
                this.isLoading = false;
                
                // Close after delay
                setTimeout(() => {
                    this.dispatchEvent(new CloseActionScreenEvent());
                }, 3000);
                return;
            }
            
        } else if (error) {
            this.showError = true;
            this.errorMessage = this.getErrorMessage(error);
            this.isLoading = false;
        }
    }

    // Get object info for record type
    @wire(getObjectInfo, { objectApiName: EVIDENCIA_RECEPCION_OBJECT })
    objectInfo;

    // Get picklist values using @wire decorator
    @wire(getPicklistValuesByRecordType, {
        objectApiName: EVIDENCIA_RECEPCION_OBJECT,
        recordTypeId: '$recordTypeId'
    })
    wiredPicklistValues({ error, data }) {
        console.log('Getting in wiredPickListValues');
        console.log('data',data);
        console.log('this.workOrderStatus',this.workOrderStatus);
        if (data && this.workOrderStatus === 'Preliquidación') {
            const fieldData = data.picklistFieldValues[PARTE_VEHICULO_FIELD.fieldApiName];
            if (fieldData) {
                this.picklistValues = fieldData.values
                    //.filter(value => value.active)
                    .map(value => value.value);
                
                console.log( 'this.picklistValues',this.picklistValues);
                // Automatically create records after loading values
                this.createRecords();
            }
            this.isLoading = false;
        } else if (error) {
            this.showError = true;
            this.errorMessage = this.getErrorMessage(error);
            this.isLoading = false;
        }
    }

    // Get record type ID from developer name
    get recordTypeId() {
        console.log('recordTypeId');
        if (this.objectInfo?.data) {
            console.log('this.objectInfo?.data', this.objectInfo?.data);
            const rtInfo = Object.values(this.objectInfo.data.recordTypeInfos).find(
                rt => rt.name === this.recordTypeName //rt => rt.developerName === this.recordTypeName
            );
            return rtInfo ? rtInfo.recordTypeId : null;
        }
        return null;
    }

    // Create records for all picklist values
    async createRecords() {
        if (!this.picklistValues.length || this.workOrderStatus !== 'Preliquidación') {
            return;
        }
        console.log('Getting in createRecords');
        this.isCreating = true;
        const createdRecords = [];
        const errors = [];

        // Create records for each picklist value
        for (const picklistValue of this.picklistValues) {
            try {
                const fields = {
                    parteVehiculo__c: picklistValue,
                    ordenTrabajo__c: this.recordId,
                    Estado__c: 'Pendiente',
                    RecordTypeId: this.recordTypeId
                };
                console.log('fields',fields);
                const recordInput = {
                    apiName: EVIDENCIA_RECEPCION_OBJECT.objectApiName,
                    fields
                };

                const result = await createRecord(recordInput);
                createdRecords.push({
                    id: result.id,
                    value: picklistValue
                });
            } catch (error) {
                errors.push({
                    value: picklistValue,
                    error: this.getErrorMessage(error)
                });
            }
        }

        this.isCreating = false;
        this.createdRecords = createdRecords;

        if (createdRecords.length > 0) {
            this.showToast(
                'Éxito', 
                `Se crearon ${createdRecords.length} registros de Evidencia de Recepción correctamente`, 
                'success'
            );
        }

        if (errors.length > 0) {
            const errorMessage = `Errores en ${errors.length} registros: ` + 
                errors.map(e => `${e.value}`).join(', ');
            this.showToast('Errores parciales', errorMessage, 'warning');
        }

        // Close the action after a short delay
        setTimeout(() => {
            this.dispatchEvent(new CloseActionScreenEvent());
        }, 3000);
    }

    // Helper methods
    showToast(title, message, variant) {
        this.dispatchEvent(new ShowToastEvent({
            title,
            message,
            variant
        }));
    }

    getErrorMessage(error) {
        if (error.body?.message) {
            return error.body.message;
        } else if (error.message) {
            return error.message;
        }
        return 'Error desconocido';
    }

    // Getter for display messages
    get statusMessage() {
        if (this.workOrderStatus !== 'Preliquidación') {
            return `La Orden de Trabajo debe estar en estado "Preliquidación". Estado actual: ${this.workOrderStatus}`;
        }
        
        if (this.isCreating) {
            return `Creando ${this.picklistValues.length} registros de Evidencia de Recepción...`;
        }
        
        if (this.createdRecords.length > 0) {
            return `Se crearon ${this.createdRecords.length} registros exitosamente. Cerrando...`;
        }
        
        return 'Cargando valores del picklist...';
    }

    get showSuccess() {
        return this.createdRecords.length > 0;
    }

    get showStatusError() {
        return this.workOrderStatus && this.workOrderStatus !== 'Preliquidación';
    }
}