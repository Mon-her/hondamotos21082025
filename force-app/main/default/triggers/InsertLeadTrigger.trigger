trigger InsertLeadTrigger on Lead (before insert) {
    if (Trigger.isBefore && Trigger.isInsert) {
        BlockObjects.validateLeadOnInsert(Trigger.new);
    }
}