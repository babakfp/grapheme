<script lang="ts">
    import { Accordion } from "@ark-ui/svelte/accordion"
    import type { AccordionItemProps } from "@ark-ui/svelte/accordion"
    import { cn } from "#/utilities/index.ts"

    let {
        class: className,
        children,
        ...restProps
    }: AccordionItemProps = $props()
</script>

<Accordion.Item
    class={cn("border-b border-gray-800", className)}
    {...restProps}
>
    {@render children?.()}
</Accordion.Item>
