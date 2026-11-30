"""enable_rls_on_public_tables

Revision ID: e5f6a7b8c9d0
Revises: d4e5f6a7b8c9
Create Date: 2026-11-30 10:38:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "e5f6a7b8c9d0"
down_revision: Union[str, None] = "d4e5f6a7b8c9"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _quote_ident(name: str) -> str:
    return f'"{name.replace(chr(34), chr(34) * 2)}"'


def _get_public_tables(bind: sa.Connection) -> list[str]:
    rows = bind.execute(
        sa.text(
            """
            SELECT c.relname
            FROM pg_class c
            JOIN pg_namespace n ON n.oid = c.relnamespace
            WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p')
            ORDER BY c.relname
            """
        )
    ).fetchall()
    return [row[0] for row in rows]


def _get_supabase_roles(bind: sa.Connection) -> set[str]:
    rows = bind.execute(
        sa.text(
            "SELECT rolname FROM pg_roles WHERE rolname IN ('service_role', 'anon', 'authenticated')"
        )
    ).fetchall()
    return {row[0] for row in rows}


def upgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name != "postgresql":
        return

    tables = _get_public_tables(bind)
    existing_roles = _get_supabase_roles(bind)

    for tbl in tables:
        quoted = _quote_ident(tbl)
        op.execute(sa.text(f"ALTER TABLE public.{quoted} ENABLE ROW LEVEL SECURITY"))

        if "service_role" in existing_roles:
            op.execute(
                sa.text(
                    f'DROP POLICY IF EXISTS "service_role_all_access" ON public.{quoted}'
                )
            )
            op.execute(
                sa.text(
                    f'CREATE POLICY "service_role_all_access" ON public.{quoted} '
                    f"FOR ALL TO service_role USING (true) WITH CHECK (true)"
                )
            )

        if "anon" in existing_roles:
            op.execute(sa.text(f"REVOKE ALL ON TABLE public.{quoted} FROM anon"))

        if "authenticated" in existing_roles:
            op.execute(sa.text(f"REVOKE ALL ON TABLE public.{quoted} FROM authenticated"))

    if "anon" in existing_roles:
        op.execute(sa.text("REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon"))
        op.execute(
            sa.text("ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon")
        )
        op.execute(
            sa.text("ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon")
        )

    if "authenticated" in existing_roles:
        op.execute(sa.text("REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM authenticated"))
        op.execute(
            sa.text(
                "ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM authenticated"
            )
        )
        op.execute(
            sa.text(
                "ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM authenticated"
            )
        )


def downgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name != "postgresql":
        return

    tables = _get_public_tables(bind)
    for tbl in tables:
        quoted = _quote_ident(tbl)
        op.execute(
            sa.text(f'DROP POLICY IF EXISTS "service_role_all_access" ON public.{quoted}')
        )
        op.execute(sa.text(f"ALTER TABLE public.{quoted} DISABLE ROW LEVEL SECURITY"))
