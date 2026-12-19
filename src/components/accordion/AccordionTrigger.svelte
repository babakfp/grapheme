<script lang="ts">
    import { Accordion } from "@ark-ui/svelte/accordion"
    import type { AccordionItemTriggerProps } from "@ark-ui/svelte/accordion"
    import IconCaretDownRegular from "phosphor-icons-svelte/IconCaretDownRegular.svelte"
    import IconCaretUpRegular from "phosphor-icons-svelte/IconCaretUpRegular.svelte"
    import { cn } from "#/utilities/index.ts"

    let {
        class: className,
        children,
        ...restProps
    }: AccordionItemTriggerProps = $props()
</script>

<Accordion.ItemTrigger
    class={cn(
        "group/accordion-trigger relative flex w-full flex-1 items-center justify-between gap-4 border border-transparent px-4 py-2 text-left text-sm font-medium transition-colors outline-none focus-visible:border-gray-500 focus-visible:outline-1 focus-visible:outline-gray-500 disabled:pointer-events-none disabled:text-gray-500",
        className,
    )}
    {...restProps}
>
    {@render children?.()}
    <span
        data-slot="accordion-trigger-icon"
        class="ml-auto shrink-0 group-aria-expanded/accordion-trigger:hidden"
    >
        <IconCaretDownRegular class="text-base text-gray-400" />
    </span>
    <span
        data-slot="accordion-trigger-icon"
        class="ml-auto hidden shrink-0 group-aria-expanded/accordion-trigger:inline"
    >
        <IconCaretUpRegular class="text-base text-gray-400" />
    </span>
</Accordion.ItemTrigger>
