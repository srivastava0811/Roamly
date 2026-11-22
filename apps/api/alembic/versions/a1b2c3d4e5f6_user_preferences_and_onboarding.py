"""user_preferences_and_onboarding

Revision ID: a1b2c3d4e5f6
Revises: 071baabf5359
Create Date: 2026-11-18 16:30:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'a1b2c3d4e5f6'
down_revision: Union[str, None] = '071baabf5359'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)

    user_columns = {col["name"] for col in inspector.get_columns("users")}
    if "onboarding_completed" not in user_columns:
        op.add_column(
            "users",
            sa.Column(
                "onboarding_completed",
                sa.Boolean(),
                server_default=sa.false(),
                nullable=False,
            ),
        )

    existing_tables = set(inspector.get_table_names())
    if "user_preferences" not in existing_tables:
        op.create_table(
            "user_preferences",
            sa.Column("id", sa.String(length=36), nullable=False),
            sa.Column("user_id", sa.String(length=36), nullable=False),
            sa.Column("travel_styles", sa.JSON(), nullable=False),
            sa.Column("interests", sa.JSON(), nullable=False),
            sa.Column("preferred_activities", sa.JSON(), nullable=False),
            sa.Column("accommodation_preferences", sa.JSON(), nullable=False),
            sa.Column("transportation_preferences", sa.JSON(), nullable=False),
            sa.Column("dietary_preferences", sa.JSON(), nullable=False),
            sa.Column("travel_pace", sa.String(length=30), nullable=False),
            sa.Column("budget_tier", sa.String(length=30), nullable=False),
            sa.Column("accessibility_needs", sa.JSON(), nullable=False),
            sa.Column("this_or_that_choices", sa.JSON(), nullable=False),
            sa.Column("notes", sa.String(length=1000), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
            sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
            sa.PrimaryKeyConstraint("id"),
        )
        op.create_index(
            op.f("ix_user_preferences_user_id"),
            "user_preferences",
            ["user_id"],
            unique=True,
        )


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)

    existing_tables = set(inspector.get_table_names())
    if "user_preferences" in existing_tables:
        op.drop_index(op.f("ix_user_preferences_user_id"), table_name="user_preferences")
        op.drop_table("user_preferences")

    user_columns = {col["name"] for col in inspector.get_columns("users")}
    if "onboarding_completed" in user_columns:
        op.drop_column("users", "onboarding_completed")
