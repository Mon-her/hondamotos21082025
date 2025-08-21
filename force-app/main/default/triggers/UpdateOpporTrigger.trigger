trigger UpdateOpporTrigger on Opportunity (before update) {
    if (!BlockObjects.ejeInCourse) {
        BlockObjects.ejeInCourse = true;
        BlockObjects.validBlock(Trigger.new, Trigger.oldMap);
    }
    
}