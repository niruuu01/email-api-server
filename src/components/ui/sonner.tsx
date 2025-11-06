import { useTheme } from "next-themes"
import { Toaster as Sonner, toast } from "sonner"

type ToasterProps = React.ComponentProps<typeof Sonner>

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = "system" } = useTheme()

  return (
    <Sonner
      theme={theme as ToasterProps["theme"]}
      className="toaster group"
      style={{ zIndex: 10003 }}
      toastOptions={{
        classNames: {
          toast:
            "group toast p-3 text-xs rounded-md border shadow-md group-[.toaster]:bg-background group-[.toaster]:text-foreground group-[.toaster]:border-border",
          title: "text-xs font-semibold",
          description: "text-xs group-[.toast]:text-muted-foreground",
          actionButton:
            "h-7 px-2 text-xs rounded group-[.toast]:bg-primary group-[.toast]:text-primary-foreground",
          cancelButton:
            "h-7 px-2 text-xs rounded group-[.toast]:bg-muted group-[.toast]:text-muted-foreground",
          closeButton: "text-foreground/50",
        },
      }}
      {...props}
    />
  )
}

export { Toaster, toast }
