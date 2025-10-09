//********************************************************************************
//*                                  ╔═╗ ┬ ╔╦╗                                   *
//*                                  ║  ┌┼─║║║                                   *
//*                                  ╚═╝└┘ ╩ ╩                                   *
//*                       ╔═╗╔═╗╔╗╔╔═╗╦ ╦╦ ╔╦╗╔═╗╔╗╔╔╦╗╔═╗                       *
//*                       ║  ║ ║║║║╚═╗║ ║║  ║ ╠═╣║║║ ║ ╚═╗                       *
//*                       ╚═╝╚═╝╝╚╝╚═╝╚═╝╩═╝╩ ╩ ╩╝╚╝ ╩ ╚═╝                       *
//* **************************************************************************** *
public with sharing class BlockObjects {
    // Se define un boleano para evitar que otro disparador ejecute el metodo de bloqueo oportunidad
    public static Boolean ejeInCourse = false;

    // Metodo de bloqueo nuevas Leads
    public static void validateLeadOnInsert(List<Lead> newLeads) {
        // Obtener nombre del tipo de registro
        Map<String, Schema.RecordTypeInfo> nameRecordId = Schema.SObjectType.Lead.getRecordTypeInfosByDeveloperName();

        // Variables para guardar los Ids
        Id recordTypeIdJuridica = null;
        Id recordTypeIdNatural  = null;

        // Persona Jurídica
        if (nameRecordId.containsKey('Persona_Juridica_Motos')) { // <-- Developer Name exacto
            recordTypeIdJuridica = nameRecordId.get('Persona_Juridica_Motos').getRecordTypeId();
        }

        // Persona Natural
        if (nameRecordId.containsKey('Persona_Natural_Motos')) {
            recordTypeIdNatural = nameRecordId.get('Persona_Natural_Motos').getRecordTypeId();
        }

        // Debug
        System.debug('Tipo de registro Persona Jurídica: ' + recordTypeIdJuridica);
        System.debug('Tipo de registro Persona Natural: ' + recordTypeIdNatural);

        // Crear un recolector de documentos sin duplicados por eso el set
        Set<String> documentNumbers = new Set<String>();

        // Recorre los Leads recibidos
        for (Lead lead : newLeads) {
            // Solo procesa los Leads con el RecordType deseado
            if ( (lead.RecordTypeId == RecordTypeIdJuridica || lead.RecordTypeId == RecordTypeIdNatural) && String.isNotBlank(lead.Nmero_de_documento__c)) {
                documentNumbers.add(lead.Nmero_de_documento__c);
            }
        }
        
        if (documentNumbers.isEmpty()) {
            return; // No hay documentos para validar o no hay Leads del RecordType deseado
        }

        // Buscar en el objeto Account por los documentos recolectados
        List<Account> existingAccounts = [
            SELECT Id, AM_Numero_de_documento__c, Politicas_Cumplimiento__c
            FROM Account
            WHERE AM_Numero_de_documento__c IN :documentNumbers
        ];

        // Crear un mapa para almacenar los documentos y cuentas relacionadas
        Map<String, Account> accountsByDocument = new Map<String, Account>();
        for (Account acc : existingAccounts) {
            // Almacenar el documento como llave y la cuenta en el mapa
            accountsByDocument.put(acc.AM_Numero_de_documento__c, acc);
        }

        // Recorrer los leads recibidos
        for (Lead lead : newLeads) {
            // Asegúrarse de que solo se valide el tipo de registro correcto
            if ((lead.RecordTypeId == RecordTypeIdJuridica || lead.RecordTypeId == RecordTypeIdNatural) && accountsByDocument.containsKey(lead.Nmero_de_documento__c)) {
                // Crear una variable que almacene la info de la cuenta a validar
                Account validAccount = accountsByDocument.get(lead.Nmero_de_documento__c);
                
                // Validar si la cuenta contiene estado Pendiente Validación Cumplimiento y evitar almacenar ese lead
                if (validAccount.Politicas_Cumplimiento__c == 'Pendiente Validación Cumplimiento') { 
                    lead.Nmero_de_documento__c.addError('Lead no se puede crear con este número de documento. Estado de la cuenta asociada no lo permite.');
                }
            }
        }
    }

    // Metodo de bloqueo nuevas oportunidades
    public static void validateOpportunityOnInsert(List<Opportunity> newOpportunity) {
        // Obtener nombre del tipo de registro
        Map<String, Schema.RecordTypeInfo> nameRecordId = Schema.SObjectType.Opportunity.getRecordTypeInfosByDeveloperName();

        for (String recordTypeName : nameRecordId.keySet()) {
            System.debug('Record Type Name: ' + recordTypeName + ' -> Info: ' + nameRecordId.get(recordTypeName));
        }

        // Variable para guardar los Id
        Id recordTypeIdMotos = null;

        // Tipo de registro para motos
        if (nameRecordId.containsKey('Motos_Opportunity_Layout')) { 
            recordTypeIdMotos = nameRecordId.get('Motos_Opportunity_Layout').getRecordTypeId();
        }

        // Debug
        System.debug('Tipo de registro Motos: ' + recordTypeIdMotos);


        // Crear un recolector de documentos sin duplicados por eso el set
        Set<Id> documentAccountIds = new Set<Id>();

        // Recorre las oportunidades recibidas
        for (Opportunity opp : newOpportunity) {
            // Solo procesa las oportunidades con el RecordType deseado
            if ( opp.RecordTypeId == recordTypeIdMotos && String.isNotBlank(opp.AccountId)) {
                documentAccountIds.add(opp.AccountId);
            }
        }
        
        if (documentAccountIds.isEmpty()) {
            return; // No hay documentos para validar o no hay oportunidades del RecordType deseado
        }

        // Buscar en el objeto Account por los documentos recolectados
        List<Account> existingAccounts = [
            SELECT Id, Politicas_Cumplimiento__c
              FROM Account
             WHERE Id IN :documentAccountIds
        ];

        // Crear un mapa para almacenar los documentos y cuentas relacionadas
        Map<String, Account> accountsByDocument = new Map<String, Account>();
        for (Account acc : existingAccounts) {
            // Almacenar el id como llave y la cuenta en el mapa
            accountsByDocument.put(acc.Id, acc);
        }

        // Recorrer los leads recibidos
        for (Opportunity opp : newOpportunity) {
            // Asegúrarse de que solo se valide el tipo de registro correcto
            if (opp.RecordTypeId == recordTypeIdMotos && accountsByDocument.containsKey(opp.AccountId)) {
                // Crear una variable que almacene la info de la cuenta a validar
                Account matchingAccount = accountsByDocument.get(opp.AccountId);
                
                // Validar si la cuenta contiene estado Pendiente Validación Cumplimiento y evitar almacenar ese lead
                if (matchingAccount.Politicas_Cumplimiento__c == 'Pendiente Validación Cumplimiento') { 
                    opp.AccountId.addError('Oportunidad no se puede crear, estado de la cuenta asociada no lo permite.');
                }
            }
        }
    }

    // Metodo de bloqueo actualización de opportunidades
    public static void validBlock(List<Opportunity> newData, Map<Id, Opportunity> oldData) {
        
        // Definir los valores que obligan al bloqueo
        Set<String> valBlock = new Set<String>{
            'Cliente con multas.',
            'Cliente con comparendos.',
            'Consulta SIMIT en proceso.'
        };

        // Recorrer el registro que se quiere actualizar
        for (Opportunity opp : newData) {
            // Crear un objeto que contenga la oportunidad antigua del recordId actual
            Opportunity old = oldData.get(opp.Id);
            
            // Validar que la oportunidad tenga un estado diferente de los bloqueados
            if ( 
                valBlock.contains(opp.Estado_SIMIT__c) &&
                valBlock.contains(old.Estado_SIMIT__c) &&
                opp.Estado_SIMIT__c == old.Estado_SIMIT__c 
            ) {
                opp.addError('Estado SIMIT no permite modificar el objeto. Contacte con el administrador.');
            }
        }
    }
}