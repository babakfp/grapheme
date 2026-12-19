import { createToaster } from "@ark-ui/svelte/toast"

export const toaster = createToaster({
    placement: "bottom-start",
    max: 1,
})
