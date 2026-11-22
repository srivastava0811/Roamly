"""milestone2_trip_wizard_and_activity_locks

Revision ID: b2c3d4e5f6a7
Revises: a1b2c3d4e5f6
Create Date: 2026-11-22 11:15:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "b2c3d4e5f6a7"
down_revision: Union[str, None] = "a1b2c3d4e5f6"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)

    trip_columns = {col["name"] for col in inspector.get_columns("trips")}
    if "origin_city" not in trip_columns:
        op.add_column("trips", sa.Column("origin_city", sa.String(length=120), nullable=True))
    if "origin_country" not in trip_columns:
        op.add_column("trips", sa.Column("origin_country", sa.String(length=100), nullable=True))
    if "origin_latitude" not in trip_columns:
        op.add_column("trips", sa.Column("origin_latitude", sa.Float(), nullable=True))
    if "origin_longitude" not in trip_columns:
        op.add_column("trips", sa.Column("origin_longitude", sa.Float(), nullable=True))
    if "children_count" not in trip_columns:
        op.add_column(
            "trips",
            sa.Column(
                "children_count",
                sa.Integer(),
                server_default=sa.text("0"),
                nullable=False,
            ),
        )
    if "children_ages" not in trip_columns:
        op.add_column(
            "trips",
            sa.Column(
                "children_ages",
                sa.JSON(),
                server_default=sa.text("'[]'"),
                nullable=False,
            ),
        )
    if "flexible_dates" not in trip_columns:
        op.add_column("trips", sa.Column("flexible_dates", sa.JSON(), nullable=True))
    if "trip_preferences" not in trip_columns:
        op.add_column(
            "trips",
            sa.Column(
                "trip_preferences",
                sa.JSON(),
                server_default=sa.text("'{}'"),
                nullable=False,
            ),
        )

    activity_columns = {col["name"] for col in inspector.get_columns("activities")}
    if "is_user_approved" not in activity_columns:
        op.add_column(
            "activities",
            sa.Column(
                "is_user_approved",
                sa.Boolean(),
                server_default=sa.false(),
                nullable=False,
            ),
        )


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)

    activity_columns = {col["name"] for col in inspector.get_columns("activities")}
    if "is_user_approved" in activity_columns:
        op.drop_column("activities", "is_user_approved")

    trip_columns = {col["name"] for col in inspector.get_columns("trips")}
    for col_name in (
        "trip_preferences",
        "flexible_dates",
        "children_ages",
        "children_count",
        "origin_longitude",
        "origin_latitude",
        "origin_country",
        "origin_city",
    ):
        if col_name in trip_columns:
            op.drop_column("trips", col_name)
