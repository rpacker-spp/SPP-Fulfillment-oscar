export const getCommunicationStatusColor = (status: string) => {
  switch (status) {
    case "Not Contacted":
      return "bg-orange-50 border-orange-200 hover:bg-orange-100";
    case "Customer Contacted":
      return "bg-green-50 border-green-200 hover:bg-green-100";
    case "Awaiting Response":
      return "bg-blue-50 border-blue-200 hover:bg-blue-100";
    case "Manual Verification Required":
      return "bg-red-50 border-red-200 hover:bg-red-100";
    default:
      return "bg-orange-50 border-orange-200 hover:bg-orange-100"; // Default to "Not Contacted" styling
  }
};

export const getCommunicationStatusBadgeColor = (status: string) => {
  switch (status) {
    case "Not Contacted":
      return "bg-orange-100 text-orange-800";
    case "Customer Contacted":
      return "bg-green-100 text-green-800";
    case "Awaiting Response":
      return "bg-blue-100 text-blue-800";
    case "Manual Verification Required":
      return "bg-red-100 text-red-800";
    default:
      return "bg-orange-100 text-orange-800";
  }
};