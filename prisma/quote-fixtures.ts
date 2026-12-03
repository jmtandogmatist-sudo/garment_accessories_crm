import * as XLSX from "xlsx";

// Hand-authored samples of the two input layouts. Values are for tests only.
export function mcQuoteFixture(): Buffer {
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([
    ["产品名称", "型号", "规格", "单价（含税）", "单价（不含税）"],
    ["三层网布热封胶带", "MC-301至MC-319", "0.25*10mm", 0.26, 0.245],
    [null, null, "0.25*12mm", 0.32, 0.30],
    [null, null, "0.3*15mm", 0.42, 0.39],
    [null, null, "0.25mm 整幅 25元"],
    ["单面布热封胶带", "MC-481至MC-489", "0.15*18mm", 0.58, 0.55],
    ["复合纯PU热封胶带", "MC-208", "0.1*20mm", 0.106, 0.10],
  ]), "三层网布胶带");
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([
    ["产品名称", "型号", "规格", "单价（含税/平米）", "单价（不含税/平米）"],
    ["热熔双面胶", "MC-3108", "0.1mm", 4.8, 4.5],
    [null, null, "0.2mm", 5.3, 5.0],
  ]), "热熔膜");
  return XLSX.write(book, { type: "buffer", bookType: "xlsx" });
}

export function yayinQuoteFixture(): Buffer {
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([
    ["示例报价单"],
    ["名称", "三层带42/43系列 （可特）", "三层带 Y-46"],
    ["12mm", 0.42, 0.47], ["18mm", 0.63, 0.68], ["厚度", "0.32", "0.45"],
    [null, "三层带 12mm以下统一按12mm"],
    ["名称", "PU 热封 Y-31"], ["15mm", 0.60], ["20mm", 0.77], ["厚度", "0.20"],
    [null, "15mm以下统一按15mm，每100米/盘"],
    ["示例返点 10万元以上--20万元以下按9.8折"],
    ["示例返点 20万元以上--40万元以下按9.6折"],
    ["示例返点 40万元以上--60万元以下按9.5折"],
    ["示例返点 60万元以上--80万元以下按9.4折"],
    ["示例返点 80万元以上按9.3折"],
    ["代发按实际运费另结"],
  ]), "合成横排报价");
  return XLSX.write(book, { type: "buffer", bookType: "biff8" });
}
