<script lang="ts">
    import { Field } from "@ark-ui/svelte/field"
    import type { FieldInputProps } from "@ark-ui/svelte/field"
    import { cn } from "#/utilities/index.ts"

    let { class: className, ...restProps }: FieldInputProps = $props()
</script>

<Field.Input
    data-slot="input"
    class={cn(
        "h-8 w-full min-w-0 border border-gray-800 bg-transparent px-2.5 py-1 text-xs transition-colors outline-none placeholder:text-gray-400 focus-visible:border-gray-500 focus-visible:outline-1 focus-visible:outline-gray-500 disabled:pointer-events-none disabled:cursor-not-allowed disabled:text-gray-500 md:text-xs",
        className,
    )}
    {...restProps}
/>
