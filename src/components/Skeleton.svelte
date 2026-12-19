<script lang="ts">
    import type { HTMLAttributes } from "svelte/elements"
    import { cn } from "#/utilities/index.ts"

    let { class: className, ...restProps }: HTMLAttributes<HTMLDivElement> =
        $props()
</script>

<div
    data-slot="skeleton"
    class={cn(
        "animate-pulse bg-gray-800 motion-reduce:animate-none",
        className,
    )}
    {...restProps}
></div>
