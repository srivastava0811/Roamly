"""milestone4_inspiration_analysis

Revision ID: d4e5f6a7b8c9
Revises: c3d4e5f6a7b8
Create Date: 2026-11-27 10:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "d4e5f6a7b8c9"
down_revision: Union[str, None] = "c3d4e5f6a7b8"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing_tables = set(inspector.get_table_names())

    if "inspiration_sources" not in existing_tables:
        op.create_table(
            "inspiration_sources",
            sa.Column("id", sa.String(length=36), nullable=False),
            sa.Column("user_id", sa.String(length=36), nullable=False),
            sa.Column("trip_id", sa.String(length=36), nullable=True),
            sa.Column("source_type", sa.String(length=30), nullable=False),
            sa.Column("source_url", sa.String(length=2048), nullable=True),
            sa.Column("content_hash", sa.String(length=64), nullable=False),
            sa.Column("title", sa.String(length=300), nullable=True),
            sa.Column("author_or_publisher", sa.String(length=200), nullable=True),
            sa.Column("thumbnail_url", sa.String(length=2048), nullable=True),
            sa.Column("extraction_status", sa.String(length=40), nullable=False),
            sa.Column("extraction_mode", sa.String(length=40), nullable=False),
            sa.Column("extracted_summary", sa.String(length=2000), nullable=True),
            sa.Column("uncertainty_notes", sa.String(length=1000), nullable=True),
            sa.Column("model_identifier", sa.String(length=100), nullable=True),
            sa.Column("prompt_tokens", sa.Integer(), server_default=sa.text("0"), nullable=False),
            sa.Column("completion_tokens", sa.Integer(), server_default=sa.text("0"), nullable=False),
            sa.Column("estimated_cost_usd", sa.Float(), server_default=sa.text("0"), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
            sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
            sa.ForeignKeyConstraint(["trip_id"], ["trips.id"], ondelete="SET NULL"),
            sa.PrimaryKeyConstraint("id"),
        )
        op.create_index(op.f("ix_inspiration_sources_user_id"), "inspiration_sources", ["user_id"], unique=False)
        op.create_index(op.f("ix_inspiration_sources_trip_id"), "inspiration_sources", ["trip_id"], unique=False)
        op.create_index(op.f("ix_inspiration_sources_content_hash"), "inspiration_sources", ["content_hash"], unique=False)

    if "inspiration_findings" not in existing_tables:
        op.create_table(
            "inspiration_findings",
            sa.Column("id", sa.String(length=36), nullable=False),
            sa.Column("source_id", sa.String(length=36), nullable=False),
            sa.Column("trip_id", sa.String(length=36), nullable=True),
            sa.Column("user_id", sa.String(length=36), nullable=False),
            sa.Column("category", sa.String(length=40), nullable=False),
            sa.Column("name", sa.String(length=200), nullable=False),
            sa.Column("city_hint", sa.String(length=120), nullable=True),
            sa.Column("country_hint", sa.String(length=100), nullable=True),
            sa.Column("description", sa.String(length=1000), nullable=True),
            sa.Column("source_evidence", sa.String(length=500), nullable=False),
            sa.Column("confidence_score", sa.Float(), server_default=sa.text("0.75"), nullable=False),
            sa.Column("estimated_cost_tier", sa.String(length=30), nullable=True),
            sa.Column("geo_verified", sa.Boolean(), server_default=sa.false(), nullable=False),
            sa.Column("verification_status", sa.String(length=40), server_default="unverified", nullable=False),
            sa.Column("verified_address", sa.String(length=255), nullable=True),
            sa.Column("latitude", sa.Float(), nullable=True),
            sa.Column("longitude", sa.Float(), nullable=True),
            sa.Column("approval_status", sa.String(length=30), server_default="pending", nullable=False),
            sa.Column("pinned_activity_id", sa.String(length=36), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
            sa.ForeignKeyConstraint(["source_id"], ["inspiration_sources.id"], ondelete="CASCADE"),
            sa.ForeignKeyConstraint(["trip_id"], ["trips.id"], ondelete="SET NULL"),
            sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
            sa.ForeignKeyConstraint(["pinned_activity_id"], ["activities.id"], ondelete="SET NULL"),
            sa.PrimaryKeyConstraint("id"),
        )
        op.create_index(op.f("ix_inspiration_findings_source_id"), "inspiration_findings", ["source_id"], unique=False)
        op.create_index(op.f("ix_inspiration_findings_trip_id"), "inspiration_findings", ["trip_id"], unique=False)
        op.create_index(op.f("ix_inspiration_findings_user_id"), "inspiration_findings", ["user_id"], unique=False)


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing_tables = set(inspector.get_table_names())

    if "inspiration_findings" in existing_tables:
        op.drop_index(op.f("ix_inspiration_findings_user_id"), table_name="inspiration_findings")
        op.drop_index(op.f("ix_inspiration_findings_trip_id"), table_name="inspiration_findings")
        op.drop_index(op.f("ix_inspiration_findings_source_id"), table_name="inspiration_findings")
        op.drop_table("inspiration_findings")

    if "inspiration_sources" in existing_tables:
        op.drop_index(op.f("ix_inspiration_sources_content_hash"), table_name="inspiration_sources")
        op.drop_index(op.f("ix_inspiration_sources_trip_id"), table_name="inspiration_sources")
        op.drop_index(op.f("ix_inspiration_sources_user_id"), table_name="inspiration_sources")
        op.drop_table("inspiration_sources")
