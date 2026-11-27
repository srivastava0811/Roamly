"""milestone3_explore_and_saved_destinations

Revision ID: c3d4e5f6a7b8
Revises: b2c3d4e5f6a7
Create Date: 2026-11-22 15:20:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "c3d4e5f6a7b8"
down_revision: Union[str, None] = "b2c3d4e5f6a7"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing_tables = set(inspector.get_table_names())

    if "curated_destinations" not in existing_tables:
        op.create_table(
            "curated_destinations",
            sa.Column("id", sa.String(length=36), nullable=False),
            sa.Column("slug", sa.String(length=120), nullable=False),
            sa.Column("name", sa.String(length=120), nullable=False),
            sa.Column("country", sa.String(length=100), nullable=False),
            sa.Column("region", sa.String(length=100), nullable=False),
            sa.Column("tagline", sa.String(length=255), nullable=False),
            sa.Column("description", sa.String(length=2000), nullable=False),
            sa.Column("latitude", sa.Float(), nullable=False),
            sa.Column("longitude", sa.Float(), nullable=False),
            sa.Column("timezone", sa.String(length=50), nullable=False),
            sa.Column("collection_tags", sa.JSON(), nullable=False),
            sa.Column("interest_tags", sa.JSON(), nullable=False),
            sa.Column("budget_tier", sa.String(length=30), nullable=False),
            sa.Column("estimated_daily_cost_usd", sa.Integer(), nullable=False),
            sa.Column("daily_cost_breakdown", sa.JSON(), nullable=False),
            sa.Column("best_months", sa.JSON(), nullable=False),
            sa.Column("kid_friendly", sa.Boolean(), server_default=sa.true(), nullable=False),
            sa.Column("suggested_days", sa.Integer(), nullable=False),
            sa.Column("hero_image_url", sa.String(length=1024), nullable=False),
            sa.Column("image_attribution", sa.String(length=255), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
            sa.PrimaryKeyConstraint("id"),
        )
        op.create_index(
            op.f("ix_curated_destinations_slug"),
            "curated_destinations",
            ["slug"],
            unique=True,
        )

    if "saved_destinations" not in existing_tables:
        op.create_table(
            "saved_destinations",
            sa.Column("id", sa.String(length=36), nullable=False),
            sa.Column("user_id", sa.String(length=36), nullable=False),
            sa.Column("destination_slug", sa.String(length=120), nullable=False),
            sa.Column("notes", sa.String(length=500), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
            sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
            sa.ForeignKeyConstraint(["destination_slug"], ["curated_destinations.slug"], ondelete="CASCADE"),
            sa.PrimaryKeyConstraint("id"),
            sa.UniqueConstraint("user_id", "destination_slug", name="uq_saved_destinations_user_slug"),
        )
        op.create_index(
            op.f("ix_saved_destinations_user_id"),
            "saved_destinations",
            ["user_id"],
            unique=False,
        )
        op.create_index(
            op.f("ix_saved_destinations_destination_slug"),
            "saved_destinations",
            ["destination_slug"],
            unique=False,
        )


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing_tables = set(inspector.get_table_names())

    if "saved_destinations" in existing_tables:
        op.drop_index(op.f("ix_saved_destinations_destination_slug"), table_name="saved_destinations")
        op.drop_index(op.f("ix_saved_destinations_user_id"), table_name="saved_destinations")
        op.drop_table("saved_destinations")

    if "curated_destinations" in existing_tables:
        op.drop_index(op.f("ix_curated_destinations_slug"), table_name="curated_destinations")
        op.drop_table("curated_destinations")
