<script lang="ts">
    import { Portal } from "@ark-ui/svelte/portal"
    import { Toast, Toaster } from "@ark-ui/svelte/toast"
    import { toaster } from "#/lib/toast.ts"
</script>

<Portal>
    <Toaster {toaster}>
        {#snippet children(toast)}
            <Toast.Root
                class="motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-4 motion-safe:data-[state=closed]:animate-out motion-safe:fade-out motion-safe:slide-out-to-left-4 motion-safe:slide-out-to-bottom-2 motion-safe:duration-200"
            >
                <div
                    class={[
                        "inline-flex border border-l-2 border-gray-800 bg-gray-900 px-4 py-2 shadow-xl",
                        {
                            "border-l-accent-400": toast().type !== "error",
                            "border-l-red-500": toast().type === "error",
                        },
                    ]}
                >
                    <Toast.Title class="min-w-0 text-xs break-words">
                        {toast().title}
                    </Toast.Title>
                </div>
            </Toast.Root>
        {/snippet}
    </Toaster>
</Portal>
