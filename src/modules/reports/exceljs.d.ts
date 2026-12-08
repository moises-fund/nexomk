// Browser build of ExcelJS: the default entry pulls Node modules the server runtime does not have.
declare module "exceljs/dist/exceljs.min.js" {
  import ExcelJS from "exceljs";
  export default ExcelJS;
}
