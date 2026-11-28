"""Source-specific parsers for exam task pages."""

from .polyakov import PolyakovParser
from .yandex import YandexParser

__all__ = ["PolyakovParser", "YandexParser"]
