<template lang="pug">
a(:href="href" @click.prevent="goUp(to)")
  slot
</template>

<script setup>
// A back arrow / "back to …" link: returns to `to` without stacking a new history entry.
import { computed } from 'vue'
import router from '@/router'
import { goUp } from '@/services/backNav'

const props = defineProps({ to: { type: String, required: true } })
const href = computed(() => router.resolve(props.to).href)
</script>
