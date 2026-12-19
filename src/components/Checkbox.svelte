<script lang="ts">
    import { Checkbox as CheckboxPrimitive } from "@ark-ui/svelte/checkbox"
    import type { CheckboxRootProps } from "@ark-ui/svelte/checkbox"
    import IconCheckRegular from "phosphor-icons-svelte/IconCheckRegular.svelte"
    import IconMinusRegular from "phosphor-icons-svelte/IconMinusRegular.svelte"
    import { cn } from "#/utilities/index.ts"

    let {
        class: className,
        checked = false,
        onCheckedChange,
        ...restProps
    }: Omit<CheckboxRootProps, "onCheckedChange"> & {
        onCheckedChange?: (checked: boolean) => void
    } = $props()
</script>

<CheckboxPrimitive.Root
    data-slot="checkbox"
    class={cn(
        "peer relative flex size-4 shrink-0 items-center justify-center border border-gray-700 outline-none after:absolute after:-inset-x-3 after:-inset-y-2 focus-visible:border-gray-500 focus-visible:outline-1 focus-visible:outline-gray-500 disabled:cursor-not-allowed disabled:border-gray-800 disabled:text-gray-500 data-checked:border-gray-200 data-checked:bg-gray-200 data-checked:text-gray-900",
        className,
    )}
    {checked}
    onCheckedChange={(details) => onCheckedChange?.(details.checked === true)}
    {...restProps}
>
    <CheckboxPrimitive.Control class="grid size-full place-content-center">
        <CheckboxPrimitive.Indicator
            class="grid place-content-center [&>svg]:size-3.5"
        >
            <IconCheckRegular />
        </CheckboxPrimitive.Indicator>
        <CheckboxPrimitive.Indicator
            indeterminate
            class="grid place-content-center [&>svg]:size-3.5"
        >
            <IconMinusRegular />
        </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Control>
    <CheckboxPrimitive.HiddenInput />
</CheckboxPrimitive.Root>
