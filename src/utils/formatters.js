export function formatDate(input) {
  if (!input) {
    return "-";
  }

  if (typeof input.toDate === "function") {
    return input.toDate().toLocaleString();
  }

  if (input instanceof Date) {
    return input.toLocaleString();
  }

  const parsed = new Date(input);
  if (Number.isNaN(parsed.getTime())) {
    return "-";
  }

  return parsed.toLocaleString();
}

export function formatList(list = []) {
  if (!Array.isArray(list) || list.length === 0) {
    return "None";
  }

  return list.join(", ");
}
