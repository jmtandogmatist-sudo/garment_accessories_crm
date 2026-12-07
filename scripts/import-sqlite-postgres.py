#!/usr/bin/env python3
"""Load and verify an SQLite snapshot against an empty, migrated PostgreSQL database.

Requires psycopg 3. Use PGHOST, PGPORT, PGUSER, PGPASSWORD and PGDATABASE
to select an empty, migrated target database.
"""
import argparse
from collections import Counter
import datetime as dt
from decimal import Decimal, ROUND_HALF_UP
import json
import os
from pathlib import Path
import sqlite3
import psycopg

LEGACY_COMPANY = "北京衣凡达商贸有限公司"
CURRENT_COMPANY = "北京衣凡达服装贸易有限公司"


def ident(value):
    return '"' + value.replace('"', '""') + '"'


def pg_value(value, data_type, table, column, numeric_scale):
    if value is None:
        return None
    if table == "Experiment" and column == "executor" and value == LEGACY_COMPANY:
        value = CURRENT_COMPANY
    if data_type == "timestamp without time zone":
        if isinstance(value, (int, float)):
            value = dt.datetime.fromtimestamp(value / 1000, tz=dt.timezone.utc)
        else:
            value = dt.datetime.fromisoformat(value)
        if value.tzinfo is not None:
            value = value.astimezone(dt.timezone.utc).replace(tzinfo=None)
    elif data_type == "boolean":
        value = bool(value)
    elif data_type in ("double precision", "real"):
        value = float(value)
    elif data_type == "numeric" and numeric_scale is not None:
        value = Decimal(str(value)).quantize(Decimal(1).scaleb(-numeric_scale), rounding=ROUND_HALF_UP)
        if value.is_zero():
            value = value.copy_abs()
    return value


def verify(source, target):
    columns = target.execute("""
        SELECT table_name, column_name, data_type, numeric_scale
        FROM information_schema.columns WHERE table_schema = 'public'
        AND table_name <> '_prisma_migrations' ORDER BY table_name, ordinal_position
    """).fetchall()
    tables = {}
    for column in columns:
        tables.setdefault(column[0], []).append(column)
    check_source_tables(source, tables)
    checked = {}
    for name, destination in tables.items():
        if not source.execute(
            "SELECT 1 FROM sqlite_master WHERE type='table' AND name=?", (name,)
        ).fetchone():
            continue
        table = ident(name)
        source_columns = {row[1] for row in source.execute(f"PRAGMA table_info({table})")}
        fields = [column for column in destination if column[1] in source_columns]
        sql_columns = ", ".join(ident(field[1]) for field in fields)
        original = Counter(
            json.dumps(tuple(pg_value(value, field[2], name, field[1], field[3]) for value, field in zip(row, fields)),
                       ensure_ascii=False, default=str)
            for row in source.execute(f"SELECT {sql_columns} FROM {table}")
        )
        copied = Counter(
            json.dumps(row, ensure_ascii=False, default=str)
            for row in target.execute(f"SELECT {sql_columns} FROM public.{table}")
        )
        if original != copied:
            raise RuntimeError(
                f"Row-level mismatch in {name}: source-only={sum((original-copied).values())}, "
                f"target-only={sum((copied-original).values())}"
            )
        checked[name] = sum(original.values())
    return checked


def check_source_tables(source, destination):
    source_tables = {
        name for (name,) in source.execute("SELECT name FROM sqlite_master WHERE type='table'")
    } - {"sqlite_sequence", "_prisma_migrations"}
    if not source_tables or not destination:
        raise RuntimeError("The SQLite source and migrated PostgreSQL target must contain business tables")
    if unknown := source_tables - destination.keys():
        raise RuntimeError(f"Unmapped source tables: {sorted(unknown)}")
    return source_tables


def transfer(source, target):
    columns = target.execute("""
        SELECT table_name, column_name, data_type, is_nullable, column_default, numeric_scale
        FROM information_schema.columns WHERE table_schema = 'public'
        AND table_name <> '_prisma_migrations' ORDER BY table_name, ordinal_position
    """).fetchall()
    if not columns:
        raise RuntimeError("Run Prisma migrations on the empty target first")
    tables = {}
    for column in columns:
        tables.setdefault(column[0], []).append(column)

    constraints = target.execute("""
      SELECT c.relname, p.conname
      FROM pg_constraint p JOIN pg_class c ON c.oid=p.conrelid
      JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE p.contype='f' AND NOT p.condeferrable AND n.nspname='public';
    """).fetchall()

    original_tables = check_source_tables(source, tables)

    counts = {}
    with target.transaction():
        target.execute("SET LOCAL lock_timeout = '10s'")
        for name in tables:
            table = f'public.{ident(name)}'
            target.execute(f"LOCK TABLE {table} IN ACCESS EXCLUSIVE MODE")
            if target.execute(f"SELECT EXISTS (SELECT FROM {table})").fetchone()[0]:
                raise RuntimeError(f"Target business table {name} must be empty")
        fks = [
            f"ALTER TABLE public.{ident(table)} ALTER CONSTRAINT {ident(name)}"
            for table, name in constraints
        ]
        for fk in fks:
            target.execute(f"{fk} DEFERRABLE")
        target.execute("SET CONSTRAINTS ALL DEFERRED")

        for name, destination in tables.items():
            if name not in original_tables:
                continue
            table = ident(name)
            count = source.execute(f"SELECT count(*) FROM {table}").fetchone()[0]
            if not count:
                continue
            source_columns = {row[1] for row in source.execute(f"PRAGMA table_info({table})")}
            allowed = {column[1] for column in destination}
            if orphaned := source_columns - allowed:
                raise RuntimeError(f"Unmapped source columns in {name}: {sorted(orphaned)}")

            fields = [column for column in destination if column[1] in source_columns]
            sql_columns = ", ".join(ident(field[1]) for field in fields)
            with target.cursor() as cur:
                with cur.copy(f"COPY public.{table} ({sql_columns}) FROM STDIN") as copy:
                    for row in source.execute(f"SELECT {sql_columns} FROM {table}"):
                        copy.write_row(tuple(
                            pg_value(value, field[2], name, field[1], field[5])
                            for value, field in zip(row, fields)
                        ))
            actual = target.execute(f"SELECT count(*) FROM public.{table}").fetchone()[0]
            if actual != count:
                raise RuntimeError(f"Imported row count mismatch for {name}: {actual} != {count}")
            for field in fields:
                if (field[4] or "").startswith("nextval("):
                    target.execute(
                        "SELECT setval(pg_get_serial_sequence(%s, %s), "
                        f"coalesce(max({ident(field[1])}), 1), count(*) > 0) FROM public.{table}",
                        (f"public.{table}", field[1]),
                    )
            counts[name] = count

        target.execute("SET CONSTRAINTS ALL IMMEDIATE")
        for fk in fks:
            target.execute(f"{fk} NOT DEFERRABLE")
    return counts


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--verify-only", action="store_true", help="Compare rows without writing")
    parser.add_argument("snapshot", type=Path)
    args = parser.parse_args()
    if not os.environ.get("PGDATABASE"):
        parser.error("PGDATABASE must name the empty target database")
    with sqlite3.connect(args.snapshot.resolve().as_uri() + "?mode=ro", uri=True) as db:
        db.execute("BEGIN")
        if db.execute("PRAGMA quick_check").fetchone() != ("ok",):
            raise SystemExit("SQLite snapshot failed integrity check")
        with psycopg.connect(autocommit=True) as target:
            if target.info.parameter_status("server_encoding") != "UTF8":
                raise SystemExit("PostgreSQL target must use UTF8 database encoding")
            if target.info.dbname != os.environ["PGDATABASE"]:
                raise SystemExit("Connected database does not match PGDATABASE")
            imported = {} if args.verify_only else transfer(db, target)
            checked = verify(db, target)
            print(json.dumps({"imported": imported, "verified": checked}, ensure_ascii=False, sort_keys=True))
