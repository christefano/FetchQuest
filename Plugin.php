<?php

namespace Kanboard\Plugin\FetchQuest;

use Kanboard\Core\Plugin\Base;

/**
 * FetchQuest: loads the next page a little early. It changes no core file and adds no route, template, or table.
 * The script only ever sends GET requests for links that pass a deny list and an allow list.
 */
class Plugin extends Base
{
    const NAME = 'FetchQuest';

    public function initialize()
    {
        $this->hook->on('template:layout:js', array('template' => 'plugins/FetchQuest/Assets/fetchquest.js'));
    }

    public function getPluginName()
    {
        return self::NAME;
    }

    public function getPluginDescription()
    {
        return t('Loads the next page when you pause on a link, so a click shows it sooner.');
    }

    public function getPluginAuthor()
    {
        return 'Christefano Reyes';
    }

    public function getPluginVersion()
    {
        return '1.0.0';
    }

    public function getPluginHomepage()
    {
        return 'https://largerobot.com/';
    }

    public function getCompatibleVersion()
    {
        return '>=1.2.55';
    }
}
