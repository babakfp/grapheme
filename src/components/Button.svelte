<script lang="ts" module>
    import type { HTMLButtonAttributes } from "svelte/elements"
    import { tv, type VariantProps } from "tailwind-variants"
    import type { WithElementRef } from "#/utilities/index.ts"

    export const buttonVariants = tv({
        base: "group/button inline-flex shrink-0 items-center justify-center border border-transparent text-xs font-medium whitespace-nowrap transition-colors outline-none select-none focus-visible:border-gray-500 focus-visible:outline-1 focus-visible:outline-gray-500 active:not-aria-[haspopup]:translate-y-px disabled:pointer-events-none disabled:text-gray-500 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        variants: {
            variant: {
                default: "bg-gray-200 text-gray-900 hover:bg-gray-300",
                outline:
                    "border-gray-800 bg-gray-950 hover:bg-gray-800 hover:text-gray-50",
                secondary: "bg-gray-800 text-gray-50 hover:bg-gray-700",
                ghost: "hover:bg-gray-800 hover:text-gray-50",
                destructive: "text-gray-200 hover:bg-gray-800",
                link: "text-gray-200 underline-offset-4 hover:underline",
            },
            size: {
                default: "h-8 gap-1.5 px-2.5",
                xs: "h-6 gap-1 px-2 text-xs [&_svg:not([class*='size-'])]:size-3",
                sm: "h-7 gap-1 px-2.5 [&_svg:not([class*='size-'])]:size-3.5",
                lg: "h-9 gap-1.5 px-2.5",
                icon: "size-8",
                "icon-xs": "size-6 [&_svg:not([class*='size-'])]:size-3",
                "icon-sm": "size-7",
                "icon-lg": "size-9",
            },
        },
        defaultVariants: {
            variant: "default",
            size: "default",
        },
    })

    export type ButtonVariant = VariantProps<typeof buttonVariants>["variant"]
    export type ButtonSize = VariantProps<typeof buttonVariants>["size"]
    export type ButtonProps = WithElementRef<
        Omit<HTMLButtonAttributes, "class">
    > & {
        class?: HTMLButtonAttributes["class"]
        variant?: ButtonVariant
        size?: ButtonSize
        children?: import("svelte").Snippet
    }
</script>

<script lang="ts">
    import type { ClassValue } from "svelte/elements"
    import { cn } from "#/utilities/index.ts"

    let {
        class: className,
        variant = "default",
        size = "default",
        ref = $bindable(null),
        type = "button",
        disabled = false,
        children,
        ...restProps
    }: ButtonProps & { class?: ClassValue } = $props()
</script>

<button
    bind:this={ref}
    data-slot="button"
    class={cn(buttonVariants({ variant, size }), className)}
    {type}
    {disabled}
    {...restProps}
>
    {@render children?.()}
</button>
