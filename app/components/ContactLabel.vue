<template><span><span class="full"><template v-for="part in field.parts" :key="part">{{ part }}<wbr></template></span><span class="brief"><template v-for="part in field.brief" :key="part">{{ part }}<wbr></template></span></span></template>

<script setup>
defineProps({ field: { type: Object, required: true } })
</script>

<style scoped>
.brief { display: none; }
@media (max-width: 999px) { .full { display: none; } .brief { display: inline; } }
</style>
