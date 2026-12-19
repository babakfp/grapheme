<script lang="ts">
    import { Accordion } from "@ark-ui/svelte/accordion"
    import type { AccordionRootProps } from "@ark-ui/svelte/accordion"
    import { cn } from "#/utilities/index.ts"

    let {
        class: className,
        children,
        ...restProps
    }: AccordionRootProps = $props()
</script>

<Accordion.Root class={cn("flex w-full flex-col", className)} {...restProps}>
    {@render children?.()}
</Accordion.Root>
