"""Tells a Magic Fairy Tree what the microphone hears: how strong 16 bands of pitches are, never the sound itself.

It hears only what the microphone picks up anyway, for the wake word for example, and never starts it (`passive`).

The Voice PE has a chip that cleans the sound for speech, and takes music for noise. `untouched_microphone` is the
channel of the voice assistant: while nobody speaks with that, the chip gives this channel the sound as it is
(tree_music.cpp). Without such a chip (`voice_kit`) only `microphone` is heard.
"""

import esphome.codegen as cg
from esphome.components import microphone, udp
import esphome.config_validation as cv
from esphome.const import CONF_ID, CONF_MICROPHONE, PLATFORM_ESP32
from esphome.core import CORE
from esphome.types import ConfigType

CODEOWNERS = ["@henkosch"]
DEPENDENCIES = ["microphone", "network", "udp"]

SAMPLE_RATE = 16000

CONF_UNTOUCHED_MICROPHONE = "untouched_microphone"
CONF_CHANNEL_0_STAGE = "channel_0_stage"

tree_music_ns = cg.esphome_ns.namespace("tree_music")
TreeMusic = tree_music_ns.class_("TreeMusic", cg.Component)

CONFIG_SCHEMA = cv.All(
    cv.Schema(
        {
            cv.GenerateID(): cv.declare_id(TreeMusic),
            cv.GenerateID(udp.CONF_UDP_ID): cv.use_id(udp.UDPComponent),
            cv.Required(CONF_MICROPHONE): microphone.microphone_source_schema(
                min_bits_per_sample=16,
                max_bits_per_sample=16,
            ),
            cv.Optional(CONF_UNTOUCHED_MICROPHONE): microphone.microphone_source_schema(
                min_bits_per_sample=16,
                max_bits_per_sample=16,
            ),
        }
    ).extend(cv.COMPONENT_SCHEMA),
    cv.only_on([PLATFORM_ESP32]),
)

FINAL_VALIDATE_SCHEMA = cv.Schema(
    {
        cv.Required(CONF_MICROPHONE): microphone.final_validate_microphone_source_schema(
            "tree_music", sample_rate=SAMPLE_RATE
        ),
        cv.Optional(
            CONF_UNTOUCHED_MICROPHONE
        ): microphone.final_validate_microphone_source_schema(
            "tree_music", sample_rate=SAMPLE_RATE
        ),
    },
    extra=cv.ALLOW_EXTRA,
)


def the_one(component: str) -> ConfigType | None:
    """The configuration of another component, whatever its id is, or None if the device has none."""
    config = CORE.config.get(component)
    return config if isinstance(config, dict) and CONF_ID in config else None


async def take_turns(var, untouched_config: ConfigType) -> None:
    """Lets the tree have the channel of the voice assistant while that does not need it."""
    voice_kit = the_one("voice_kit")
    if voice_kit is None or CONF_CHANNEL_0_STAGE not in voice_kit:
        return
    cg.add_define("USE_TREE_MUSIC_VOICE_KIT")
    chip = await cg.get_variable(voice_kit[CONF_ID])
    cg.add(var.set_voice_kit(chip, voice_kit[CONF_CHANNEL_0_STAGE]))
    source = await microphone.microphone_source_to_code(untouched_config, passive=True)
    cg.add(var.set_untouched_source(source))
    if assistant := the_one("voice_assistant"):
        cg.add(var.set_voice_assistant(await cg.get_variable(assistant[CONF_ID])))
    if wake_word := the_one("micro_wake_word"):
        cg.add(var.set_micro_wake_word(await cg.get_variable(wake_word[CONF_ID])))


async def to_code(config: ConfigType) -> None:
    var = cg.new_Pvariable(config[CONF_ID])
    await cg.register_component(var, config)

    source = await microphone.microphone_source_to_code(
        config[CONF_MICROPHONE], passive=True
    )
    cg.add(var.set_microphone_source(source))

    sender = await cg.get_variable(config[udp.CONF_UDP_ID])
    cg.add(sender.set_should_broadcast())
    cg.add(var.set_udp(sender))

    if untouched_config := config.get(CONF_UNTOUCHED_MICROPHONE):
        await take_turns(var, untouched_config)
