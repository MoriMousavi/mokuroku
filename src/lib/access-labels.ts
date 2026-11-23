export function accessLevelLabelFa(level: string): string {
  switch (level) {
    case "public":
      return "عمومی";
    case "restricted":
      return "محدود";
    default:
      return "خصوصی";
  }
}
