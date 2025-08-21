trigger InsertOpporTrigger on Opportunity (before insert) {
    if (Trigger.isBefore && Trigger.isInsert) {
        BlockObjects.validateOpportunityOnInsert(Trigger.new);
    }
}