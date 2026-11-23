ALTER TABLE "Experiment" ALTER COLUMN "executor" SET DEFAULT '北京衣凡达服装贸易有限公司';
UPDATE "Experiment"
SET "executor" = '北京衣凡达服装贸易有限公司'
WHERE "executor" = '北京衣凡达商贸有限公司';
