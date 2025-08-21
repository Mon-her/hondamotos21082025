//********************************************************************************
//*                                  ╔═╗ ┬ ╔╦╗                                   *
//*                                  ║  ┌┼─║║║                                   *
//*                                  ╚═╝└┘ ╩ ╩                                   *
//*                       ╔═╗╔═╗╔╗╔╔═╗╦ ╦╦ ╔╦╗╔═╗╔╗╔╔╦╗╔═╗                       *
//*                       ║  ║ ║║║║╚═╗║ ║║  ║ ╠═╣║║║ ║ ╚═╗                       *
//*                       ╚═╝╚═╝╝╚╝╚═╝╚═╝╩═╝╩ ╩ ╩╝╚╝ ╩ ╚═╝                       *
//* **************************************************************************** *
// Nombre del endpoint
@RestResource(urlMapping='/GetResponseSIMIT/*')
global with sharing class GetResponseSIMIT {

    @HttpPost
    global static void updateOpportunity() {
        // Obtener el objeto RestRequest que contiene el cuerpo de la solicitud
        RestRequest req = RestContext.request;
        // Obtener el cuerpo de la solicitud como una cadena (String)
        String requestBody = req.requestBody.toString();
                
        // Deserializar el JSON recibido en un mapa 
        Map<String, Object> oppData = (Map<String, Object>) JSON.deserializeUntyped(requestBody);

        String statusValue;

        // Verifica si la clave 'status' existe y no es nula
        if (oppData.containsKey('status') && oppData.get('status') != null) {
            // Si existe, asigna su valor a la variable
            statusValue = String.valueOf(oppData.get('status'));
        } 

        // Validar si el estado tiene valor 'started' para omitir esta ejecución.
        // Esto se hace para evitar una doble entrada al metodo, ya que el bot ingresa 2 veces, uno con estado 'started' 
        // y otro con el estado esperado 'success', 'failed', etc.
        if (statusValue != 'started') {
            // Crear instancia de respuesta
            RestResponse res = RestContext.response;

            // Crear objeto de log para almacenar datos globales
            Log_Consulta_SIMIT__c log = new Log_Consulta_SIMIT__c();

            // Crear objeto con el valor de la etiqueta jobUid
            Object jobUidObject = oppData.get('jobUid');

            String idJob;

            // Validar que el jobUid no sea nulo
            if (jobUidObject != null) {
                try {
                    idJob = (String) jobUidObject;
                } catch (TypeException e) {
                    // En caso de que el valor no sea un Id válido
                    res.statusCode   = 400; // 400 Bad Request
                    res.responseBody = Blob.valueOf('{"status":"error", "message":"El jobUid esta vacio"}');

                    return; 
                }
            }

            if (idJob == null) {
                System.debug('Error: El jobUid es nulo.');
                return;
            }

            // Almacenar cuerpo de la respuesta y Id de job
            log.JSON_de_respuesta__c         = requestBody;
            log.ID_JOB__c                    = idJob;
            Log_Consulta_SIMIT__c actualLog  = getLog(idJob);
            log.Id                           = actualLog.Id;

            update log;

            // Crear objeto de la oportunidad para almacenar datos temporales
            Opportunity UpdateOpportunity = new Opportunity();

            if (statusValue == 'success') {
                // Navegar a la primera etiqueta 'output'
                Map<String, Object> firstLabel = (Map<String, Object>) oppData.get('output');

                // Navegar a la segunda etiqueta 'output' para llegar a los datos finales
                Map<String, Object> secondLabel = (Map<String, Object>) firstLabel.get('output');

                // Obtener la información resultante de la consulta SIMIT 
                String  oppId  = (String)  secondLabel.get('oportunidadSF');
                Integer multas = (Integer) secondLabel.get('multas');
                Integer compa  = (Integer) secondLabel.get('comparendos');
                Integer acpag  = (Integer) secondLabel.get('acuerdosPago');
                Integer total  = (Integer) secondLabel.get('total');

                try {
                    // Validar que la oportunidad no se encuentre vacia
                    if (oppId == null) {
                        // Si no se encuentra el ID en el cuerpo, lanzar un error
                        System.debug('oportunidadSF vacio en cuerpo: ');
                        //throw new CustomException('Lead Id is required in the request body.');
                    }
            
                    UpdateOpportunity.Id = oppId;

                    // Visualizar en debugg los valores recibidos
                    System.debug('Multas: ' + multas);
                    System.debug('Comparendos: ' + compa);
                    System.debug('Acuerdos de pagos: ' + acpag);
                    System.debug('Total: ' + total);

                    // Si no tiene multas, comparendos ni acuerdos de pago el cliente tendra estado 'Cliente Aprobado SIMIT.'
                    //if (multas == 0 && compa == 0 && acpag == 0) {
                    if (multas == 0 && acpag == 0) {
                        UpdateOpportunity.Estado_SIMIT__c = 'Cliente Aprobado SIMIT.';
                    }
                    // Si tiene multas y tiene acuerdos de pago el cliente tendra estado 'Cliente con acuerdo de pago multas.'
                    else if (multas != 0 && acpag != 0) {
                        UpdateOpportunity.Estado_SIMIT__c = 'Cliente con acuerdo de pago multas.';
                    }
                    // Si tiene multas pero no tiene acuerdos de pago el cliente tendra estado 'Cliente con multas.'
                    else if (multas != 0 && acpag == 0) {
                        UpdateOpportunity.Estado_SIMIT__c = 'Cliente con multas.';
                    }
                    // Si no tiene multas pero tiene acuerdos de pago el cliente tendra estado 'Cliente con acuerdo de pago multas.'
                    else if (multas == 0 && acpag != 0) {
                        // Actualizar los campos del Lead con los datos recibidos
                        UpdateOpportunity.Estado_SIMIT__c = 'Cliente con acuerdo de pago multas.';
                    }
                    // Validación opcional si tiene comparendos (Agregar posiblemente en el futuro)
                    //else if (compa != 0) {
                        // Actualizar los campos del Lead con los datos recibidos
                        //existingOpportunity.Estado_SIMIT__c = 'Cliente con comparendos.';
                    //}
    
                    // Enviar una respuesta de éxito
                    res.statusCode   = 200; // 200 OK
                    res.responseBody = Blob.valueOf('{"status":"success", "message":"Oportunidad actualizada con exito:", "id":"' + UpdateOpportunity.Id + '"}');

                } catch (QueryException e) {
                    // Manejar si la oportunidad no fue encontrada
                    res.statusCode   = 404; // 404 Not Found
                    res.responseBody = Blob.valueOf('{"status":"error", "message":"Oportunidad no encontrada con ID: ' + ((String) secondLabel.get('oportunidadSF')) + '"}');
                } catch (Exception e) {
                    // Manejar otros errores
                    res.statusCode   = 400; // 400 Bad Request
                    res.responseBody = Blob.valueOf('{"status":"error", "message":"' + e.getMessage() + '"}');
                }
            }else {
                // En caso de que el estado sea failed
                UpdateOpportunity.Id = actualLog.Oportunidad__c;
                UpdateOpportunity.Estado_SIMIT__c = 'Fallo en consulta SIMIT.';

                res.statusCode   = 500; // 500 Internal Error
                res.responseBody = Blob.valueOf('{"status":"error", "message":"Ocurrio un error estado ' + statusValue + ' en job: ' + idJob + '"}');
            }

            // Realizar la actualización en la base de datos
            update UpdateOpportunity;
        }        
    }

    // Metodo para obtener Id de log para actualización 
    private static Log_Consulta_SIMIT__c getLog(String recordId) {
        try {
        Log_Consulta_SIMIT__c logRecord = [SELECT Id, Oportunidad__c FROM Log_Consulta_SIMIT__c WHERE ID_JOB__c = :recordId LIMIT 1];

        // Si la consulta tiene éxito, devuelve el Id
        return logRecord;

        } catch (QueryException e) {
            // Si la consulta no devuelve resultados, se captura la excepción
            // y se devuelve null
            return null;
        }
    }
}