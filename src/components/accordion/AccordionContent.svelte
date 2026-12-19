<script lang="ts">
    import { Accordion } from "@ark-ui/svelte/accordion"
    import type { AccordionItemContentProps } from "@ark-ui/svelte/accordion"
    import { cn } from "#/utilities/index.ts"

    let {
        class: className,
        children,
        ...restProps
    }: AccordionItemContentProps = $props()
</script>

<Accordion.ItemContent
    class={cn("border-t border-gray-800 py-2", className)}
    {...restProps}
>
    {@render children?.()}
</Accordion.ItemContent>
