import terraformIcon from '@/assets/terraform-icon.svg'

/** The Terraform product mark, used wherever a `.tf` file or the module is shown. */
export function TerraformIcon({ className = 'size-4' }: { className?: string }) {
  return (
    <img
      src={terraformIcon}
      alt=""
      aria-hidden
      draggable={false}
      className={`${className} shrink-0 object-contain`}
    />
  )
}
