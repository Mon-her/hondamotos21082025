//********************************************************************************
//*                                  ╔═╗ ┬ ╔╦╗                                   *
//*                                  ║  ┌┼─║║║                                   *
//*                                  ╚═╝└┘ ╩ ╩                                   *
//*                       ╔═╗╔═╗╔╗╔╔═╗╦ ╦╦ ╔╦╗╔═╗╔╗╔╔╦╗╔═╗                       *
//*                       ║  ║ ║║║║╚═╗║ ║║  ║ ╠═╣║║║ ║ ╚═╗                       *
//*                       ╚═╝╚═╝╝╚╝╚═╝╚═╝╩═╝╩ ╩ ╩╝╚╝ ╩ ╚═╝                       *
//* **************************************************************************** *
// Nombre del endpoint
@RestResource(urlMapping='/CreateLeadFromSap/*')
global with sharing class CreateLeadFromSap {

    @HttpPost
    global static void createAccount() {
        // Obtener el objeto RestRequest que contiene el cuerpo de la solicitud
        RestRequest req = RestContext.request;
        
        // Obtener el cuerpo de la solicitud como una cadena (String)
        String jsonInput = req.requestBody.toString();
        
        System.debug('Cuerpo de la solicitud: ' + jsonInput);
        
        // Verifica si el cuerpo está vacío
        if (String.isEmpty(jsonInput)) {
            // Crear un Map con la estructura de la respuesta de error
            Map<String, Object> error = new Map<String, Object>();
            error.put('ID', '');
            error.put('MESSAGE', 'El cuerpo de la solicitud está vacío');
            error.put('CODE_MSG', '');
            error.put('TYPE', 'error');
            
            // Convertir el Map a una cadena JSON
            //String jsonResponse = JSON.serialize(error);
            RestContext.response.responseBody = Blob.valueOf(JSON.serialize(error));
            
            // Establecer los encabezados y cuerpo de la respuesta
            RestContext.response.addHeader('Content-Type', 'application/json');
            return;
        }

        // Deserializamos el JSON para obtener los parámetros BODY y MESSAGE
        Map<String, Object> parsedInput = (Map<String, Object>) JSON.deserializeUntyped(jsonInput);
        
        Object bodyObj = parsedInput.get('BODY');
        //Object messa   = parsedInput.get('MESSAGE');
        
        // Inicializamos las listas para almacenar los resultados
        List<Map<String, Object>> bodyList = new List<Map<String, Object>>();
        List<Map<String, Object>> messageList = new List<Map<String, Object>>();
        
        // Verifica si BODY es un Map (objeto único)
        if (bodyObj instanceof Map<String, Object>) {
            Map<String, Object> leadFields = (Map<String, Object>) bodyObj;
            // Crear el Lead desde el objeto único
            Map<String, Object> result = createLeadFromMap(leadFields, messageList);
        } 
        // Si BODY es una lista (múltiples objetos)
        else if (bodyObj instanceof List<Object>) {
            List<Object> inputList = (List<Object>) bodyObj;
            
            Integer codigoRegistro = 0;  // Número de línea de los registros

            // Recorrer la lista y procesar cada elemento individualmente
            for (Object item : inputList) {
                codigoRegistro++;
                if (item instanceof Map<String, Object>) {
                    Map<String, Object> leadFields = (Map<String, Object>) item;
                    // Llamar a la función que crea el lead y maneja errores
                    Map<String, Object> result = createLeadFromMap(leadFields, messageList);
                } else {
                    // Si el elemento no es válido, agregar un mensaje de error a MESSAGE
                    Map<String, Object> error = new Map<String, Object>();
                    error.put('ID', 'Registro Linea: ' + codigoRegistro);
                    error.put('MESSAGE', 'Registro no válido en la lista.');
                    error.put('CODE_MSG', '');
                    error.put('TYPE', 'error');
                    messageList.add(error); // Añadir al MESSAGE
                }
            }
        } else {
            // Si BODY tiene un formato inválido, agregar un mensaje de error a MESSAGE
            Map<String, Object> error = new Map<String, Object>();
            error.put('ID', '');
            error.put('MESSAGE', 'Formato de JSON no válido');
            error.put('CODE_MSG', '');   
            error.put('TYPE', 'error');
            messageList.add(error); // Añadir al MESSAGE
        }
        
        // Crear la respuesta estructurada según el esquema XSD
        Map<String, Object> responseMap = new Map<String, Object>();
        responseMap.put('MESSAGE', messageList); // Agregar MESSAGE
        responseMap.put('BODY', bodyObj); // Agregar BODY
        //Ver por consola el resultado a enviar a PO
        System.debug('Mensaje de salida' + responseMap);
        
        RestContext.response.responseBody = Blob.valueOf(JSON.serialize(responseMap));
  
        // Establecer los encabezados y cuerpo de la respuesta
        RestContext.response.addHeader('Content-Type', 'application/json');
    }
    
    // Método para crear un Lead a partir de un mapa de campos
    private static Map<String, Object> createLeadFromMap(Map<String, Object> leadFields, List<Map<String, Object>> messageList) {
        // Crear un mapa para almacenar el resultado
        Map<String, Object> result = new Map<String, Object>();
        
        // Crear una nueva instancia del Lead 
        Lead newLead = new Lead();

        // Asignamos los campos de cada Lead
        newLead.Salutation 			  		 = (String)leadFields.get('SALUTATION'); 
        newLead.RecordTypeId 		  		 = (String)leadFields.get('RECORD_TYPE'); 
        newLead.FirstName 			  		 = (String)leadFields.get('FIRSTNAME');
        newLead.LastName 			  		 = (String)leadFields.get('LASTNAME');
        // Conversion de entero a string
        newLead.MobilePhone                  = String.valueOf(leadFields.get('MOBILEPHONE'));
        
        newLead.Email 				  		 = (String)leadFields.get('EMAIL');
        newLead.Tipo_de_documento__c  		 = (String)leadFields.get('TYPE_DOCUMENT'); 
        
        // Conversion de entero a string
        newLead.Nmero_de_documento__c 		 = String.valueOf(leadFields.get('DOCUMENT'));
        
        newLead.Producto_de_inter_s_Motos__c = (String)leadFields.get('PRODUCT');
        newLead.Notas__c 					 = (String)leadFields.get('NOTES');
        newLead.Status 					     = (String)leadFields.get('STATUS'); 
		newLead.Company 			  		 = (String)leadFields.get('COMPANY');
        newLead.LeadSource 			  		 = (String)leadFields.get('LEAD_SOURCE');
        
        // Mapear campos adicionales (Opcional)
        // Cliente solicito agregar campo modificable de Organización de ventas 18/06/2025
        newLead.Organizacion_de_ventas_copy__c = String.valueOf(leadFields.get('INPUT01'));
        // newLead.NombreCampo2 			  		 = (String)leadFields.get('INPUT02');
        // newLead.NombreCampo3 			  		 = (String)leadFields.get('INPUT03');
        
        try {
            // Insertar utilizando Database.insert, con control de errores
            Database.SaveResult saveResult = Database.insert(newLead, false);  // false para no hacer "rollback" en caso de error

            // Verificar si la operación fue exitosa
            if (saveResult.isSuccess()) {
                result.put('ID', String.valueOf(leadFields.get('ID')));
                result.put('MESSAGE', 'Lead creado exitosamente con ID: ' + newLead.Id);
                result.put('CODE_MSG', 'SUCCESSFUL_INSERTION');   
                result.put('TYPE', 'success');
                messageList.add(result); // Añadir al MESSAGE
                System.debug('Mensaje de salida' + result);
            } else {
                
                // Agregar detalles de los errores
                for (Database.Error err : saveResult.getErrors()) {
                    Map<String, Object> error = new Map<String, Object>();
                    error.put('ID', String.valueOf(leadFields.get('ID')));
                    error.put('MESSAGE', err.getMessage()); // Agregar el mensaje de detalle
                    error.put('CODE_MSG', String.valueOf(err.getStatusCode())); // Convertir StatusCode a String
                    error.put('TYPE', 'error');
                    messageList.add(error); // Añadir al MESSAGE
                    System.debug('Mensaje de salida' + error);
                }
            }
        } catch (Exception e) {
            // Manejo de errores generales (otros tipos de excepciones)
            Map<String, Object> error = new Map<String, Object>();
            error.put('ID', String.valueOf(leadFields.get('ID')));
            error.put('MESSAGE', 'Error desconocido al crear el Lead: ' + e.getMessage());
            error.put('CODE_MSG', ''); 
            error.put('TYPE', 'error');
            messageList.add(error); // Añadir al MESSAGE
            System.debug('Mensaje de salida' + error);
        }
        
        return result; // Retorna el resultado solo si el Lead es válido
    }
}