<?php

namespace Kanboard\Plugin\FetchQuest;

use Kanboard\Core\Plugin\Base;
use Kanboard\Core\Security\Role;

/**
 * FetchQuest: loads the next page a little early. It changes no core file and adds no route, template, or table.
 * The script only ever sends GET requests for links that pass a deny list and an allow list.
 */
class Plugin extends Base
{
    const NAME = 'FetchQuest';

    public function initialize()
    {
        // KanDo's command palette asks every plugin for commands, so this row lives here and a controller rename stays in this plugin. Without KanDo nothing calls this.
        $this->hook->on('kando:commands', function (array $user, $projectId) {
            $out = array();

            if ($this->helper->user->hasAccess('SettingsController', 'index')) {
                $out[] = array(
                    'id' => 'plugin.fetchquest-settings',
                    'title' => t('%s Settings', 'FetchQuest'),
                    'group' => t('Administration'),
                    'icon' => 'download',
                    'url' => $this->helper->url->to('SettingsController', 'index', array('plugin' => 'FetchQuest')),
                    'keywords' => array('settings', 'plugin', 'fetch', 'import', 'urls'),
                );
            }

            return $out;
        });

        $this->hook->on('template:layout:js', array('template' => 'plugins/FetchQuest/Assets/fetchquest.js'));

        // Admin-only debug badge: window.FetchQuestAdmin is set by this route (an external script tag, since
        // Kanboard's CSP blocks inline script content), and fetchquest.js builds the badge itself from it.
        $this->route->addRoute('/fetchquest/flag.js', 'FlagController', 'js', 'FetchQuest');
        $this->applicationAccessMap->add('FlagController', 'js', Role::APP_PUBLIC);
        $this->template->hook->attachCallable('template:layout:head', 'FetchQuest:hook/flag_script', function () {
            return array('logged_in' => $this->userSession->isLogged());
        });

        // The settings page (prefetch cache window). Admins only, like core's own settings pages.
        $this->applicationAccessMap->add('SettingsController', '*', Role::APP_ADMIN);
        $this->route->addRoute('/settings/fetchquest', 'SettingsController', 'index', 'FetchQuest');
        $this->template->hook->attach('template:config:sidebar', 'FetchQuest:hook/config_sidebar');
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
        return '1.0.1';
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
